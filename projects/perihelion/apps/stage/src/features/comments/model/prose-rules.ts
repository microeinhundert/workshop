import { Array, Function, Number, Option, pipe, String } from 'effect';

import type { CommentBlock } from '#src/features/comments/model/comment-block.ts';
import type { CommentFinding, CommentRule } from '#src/features/comments/model/comment-finding.ts';
import type { CommentedSource } from '#src/features/comments/model/commented-source.ts';

/**
 * Something a comment must not say: how it is found in its text, whose lines a line break apart are read as one, and
 * what a finding says of the words found.
 */
interface Prohibition {
  /**
   * Whether it is looked for in the snippets in backticks too.
   */
  readonly isInCode: boolean;
  readonly message: (found: string) => string;
  readonly patterns: readonly RegExp[];
  readonly rule: CommentRule;
}

/**
 * The words that tell what the code was, what it is yet to be, or which issue a comment belongs to. Only phrases that
 * tell nothing else are listed: `now`, `new`, `no longer` and `was` alone describe the show's own present too often
 * (a valve that no longer blows, the new prism of a wheel) to be told apart without reading the sentence.
 */
const HISTORY: Prohibition = {
  isInCode: false,
  message: (found) => {
    return `\`${found}\` tells of another state of the code: say what the thing is now; the change belongs in the commit or an issue.`;
  },
  patterns: [
    /\b(?:previously|formerly|originally)\b/iu,
    /\bused\s+to\s+(?:be|do|have|hold|return|take)\b/iu,
    /\b(?:was|were|has\s+been|have\s+been|had\s+been)\s+(?:deprecated|fixed|refactored|renamed|reworked|rewritten)\b/iu,
    /\b(?:earlier|former|old|previous)\s+(?:approach|behaviou?r|implementation|logic|solution)\b/iu,
    /\bno\s+longer\s+(?:necessary|needed|required|supported|used)\b/iu,
    /\bbefore\s+(?:the|this)\s+(?:commit|fix|refactor(?:ing)?)\b/iu,
    /\bfix(?:e[ds])?\s+#\d+/iu,
    /^\s*\(?#\d{2,}\b/u,
    /\b(?:FIXME|HACK|TODO|XXX)\b/u,
  ],
  rule: 'history',
};

/**
 * A section of a document cited by its heading in quotes, before or after the document's path, which names no anchor.
 */
const QUOTED_SECTION: Prohibition = {
  isInCode: true,
  message: Function.constant('a section is cited by its heading in quotes: write the path from the repository root with its anchor, `<path>.md#<anchor>`.'),
  patterns: [/(?<![\w./-])[\w./-]+\.mdx?(?![\w#])`?,?\s+\(?(?:section\s+|under\s+|in\s+)?["“][^"“”]+["”]/u, /["“][^"“”]+["”]\s+(?:in|of)\s+`?[\w./-]+\.mdx?(?![\w#])/u],
  rule: 'section-citation',
};

/**
 * The path of a document that a line break cuts at one of its slashes, or the space a wrap leaves in its place.
 */
const BROKEN_PATH: Prohibition = {
  isInCode: true,
  message: Function.constant('the path of a document is broken in two: write it as one word, so the citation can be checked.'),
  patterns: [/(?<![\w./-])[\w./-]*\/\s[\w./-]+\.mdx?\b/u],
  rule: 'section-citation',
};

/**
 * What no comment says.
 */
const PROHIBITIONS = [HISTORY, QUOTED_SECTION, BROKEN_PATH];

/**
 * A name or a snippet in backticks, which a comment names and does not say.
 */
const CODE_SPAN = /`[^`\n]*`/gu;

/**
 * What a comment says with every snippet in backticks blanked, its line breaks kept.
 */
const withoutCode = String.replaceAll(CODE_SPAN, '``');

/**
 * The finding of something a comment must not say, at the line it starts on; none where the comment does not say it.
 */
const prohibitionFinding = ({ line, texts }: CommentBlock, { isInCode, message, patterns, rule }: Prohibition): Option.Option<CommentFinding> => {
  const text = Array.join(texts, '\n');
  const said = isInCode ? text : withoutCode(text);

  return pipe(
    patterns,
    Array.findFirst((pattern) => {
      return String.match(said, pattern);
    }),
    Option.map(({ 0: found, index = 0 }) => {
      const words = String.trimStart(found);
      const before = String.slice(said, 0, index + String.length(found) - String.length(words));

      const at = pipe(before, String.split('\n'), Array.length, Number.sum(line - 1));

      return {
        fixable: Option.none(),
        line: at,
        lines: Array.range(at, at + Array.length(String.split(words, '\n')) - 1),
        message: message(words),
        rule,
      };
    }),
  );
};

/**
 * What the comments of a file say that no comment should, once for each comment and kind.
 */
export const prohibitedProse = ({ blocks }: CommentedSource): readonly CommentFinding[] => {
  const prose = Array.filter(blocks, ({ form }) => {
    return form !== 'directive';
  });

  return pipe(Array.cartesianWith(prose, PROHIBITIONS, prohibitionFinding), Array.getSomes);
};
