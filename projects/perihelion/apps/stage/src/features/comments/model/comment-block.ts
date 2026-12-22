import { Array, Function, Option, pipe, String, Tuple } from 'effect';

import type { LineRange } from '#src/features/comments/model/changed-lines.ts';
import type { SourceLanguage } from '#src/features/comments/model/source-language.ts';
import { LINE_BREAK, type SourceText } from '#src/features/comments/model/source-text.ts';
import type { SourceToken } from '#src/features/comments/model/source-tokens.ts';

/**
 * How a comment is written: a doc comment (`/** … *\/`), another block (`/* … *\/`), a run of lines in slashes (`//`)
 * or in three (`///`), or a line that instructs a tool (`// NOLINTNEXTLINE`, `// clang-format off`), which is no prose.
 */
export type CommentForm = 'block' | 'directive' | 'doc' | 'slashes' | 'tripleSlashes';

/**
 * A comment as a reader sees it: a block, or the lines in slashes that follow on from each other.
 */
export interface CommentBlock {
  /**
   * The offset just past its last character.
   */
  readonly end: number;
  readonly form: CommentForm;
  /**
   * What stands before it on its first line, white space alone where it has its lines to itself.
   */
  readonly indent: string;
  /**
   * Whether no code shares its lines, and it is not marked as documenting the code before it (`///<`).
   */
  readonly isAlone: boolean;
  /**
   * The line it starts on, counted from 1.
   */
  readonly line: number;
  /**
   * The line break of the file it stands in.
   */
  readonly lineBreak: string;
  /**
   * The offset of its first character.
   */
  readonly start: number;
  /**
   * What each of its lines says, without the frame; empty for a line that is its frame alone.
   */
  readonly texts: readonly string[];
  /**
   * Its lines as written, the first from its own first character.
   */
  readonly written: readonly string[];
}

/**
 * The lines a comment stands on.
 */
export const linesOf = ({ line, written }: CommentBlock): LineRange => {
  return {
    first: line,
    last: line + Array.length(written) - 1,
  };
};

/**
 * What a line in slashes says to a tool rather than a reader.
 */
const DIRECTIVE = /^\/\/\s*(?:NOLINT|clang-format |IWYU pragma|cspell|ReSharper |#(?:end)?region)/u;

/**
 * The form of a comment.
 */
const formOf = (text: string): CommentForm => {
  const rules: readonly (readonly [boolean, CommentForm])[] = [
    [DIRECTIVE.test(text), 'directive'],
    [String.startsWith(text, '///'), 'tripleSlashes'],
    [String.startsWith(text, '//'), 'slashes'],
    [/^\/\*\*(?!\/)/u.test(text), 'doc'],
  ];

  return pipe(
    Array.findFirst(rules, ([applies]) => {
      return applies;
    }),
    Option.match({
      onNone: Function.constant('block'),
      onSome: Tuple.get(1),
    }),
  );
};

/**
 * The frame before the text of a block's line: its star, with the space after it, and what stands before the star.
 */
const BLOCK_FRAME = /^\s*(?:\*(?!\/) ?)?/u;

/**
 * The opener and the closer of a block.
 */
const BLOCK_ENDS = /^\/\*\*?|\*\/$/gu;

/**
 * The slashes before the text of a line, with the space after them.
 */
const SLASHES_FRAME = /^\/{2,3} ?/u;

/**
 * The tags around the summary of a C# doc comment, which a block has no use for.
 */
const SUMMARY_TAG = /<\/?summary>/gu;

/**
 * Whether a line says something.
 */
export const isSaying = (text: string) => {
  return pipe(text, String.trim, String.isNonEmpty);
};

/**
 * What the lines of a block say, without its opener, its closer and the stars.
 */
const blockTexts = (written: string) => {
  return pipe(
    written,
    String.replaceAll(BLOCK_ENDS, ''),
    String.split(LINE_BREAK),
    Array.map((line) => {
      return pipe(line, String.replace(BLOCK_FRAME, ''), String.trimEnd);
    }),
  );
};

/**
 * A comment with its form, and whether it has its lines to itself.
 */
interface FormedComment {
  readonly form: CommentForm;
  readonly isAlone: boolean;
  readonly token: SourceToken;
}

/**
 * What a comment in slashes says, line by line: one, and any that a backslash carries it over.
 */
const slashesTexts = (language: SourceLanguage, { form, token }: FormedComment): readonly string[] => {
  const isTagged = language === 'csharp' && form === 'tripleSlashes';
  const said = String.replace(token.text, SLASHES_FRAME, '');
  const untagged = isTagged ? String.replaceAll(said, SUMMARY_TAG, '') : said;

  return pipe(untagged, String.split(LINE_BREAK), Array.map(String.trimEnd));
};

/**
 * Whether only white space stands beside a comment on its lines.
 */
const isAlone = ({ lines, text }: SourceText, { column, end, line }: SourceToken) => {
  const lineEnd = Option.getOrElse(String.indexOf(text, '\n', end), () => {
    return String.length(text);
  });

  const before = Option.exists(Array.get(lines, line - 1), (written) => {
    return isSaying(String.slice(written, 0, column));
  });

  return !before && !isSaying(String.slice(text, end, lineEnd));
};

/**
 * Whether a comment follows on from another: both are lines in the same slashes, one below the other in one column.
 */
const followsOn = (previous: FormedComment, comment: FormedComment) => {
  if (!previous.isAlone || previous.form !== comment.form || !Array.contains(['slashes', 'tripleSlashes'], comment.form)) {
    return false;
  }

  return comment.token.line === previous.token.line + 1 && comment.token.column === previous.token.column;
};

/**
 * The mark of a comment that documents the code before it. A C# doc comment may open with a tag right after its
 * slashes.
 */
const DOCUMENTS_BEFORE = /^\/(?:\/\/|\*\*)<(?![\w/])/u;

/**
 * What stands before a comment on its first line.
 */
const indentOf = ({ lines }: SourceText, { column, line }: SourceToken) => {
  return pipe(Array.get(lines, line - 1), Option.map(String.slice(0, column)), Option.getOrElse(Function.constant('')));
};

/**
 * The comment that a block, or lines in slashes that follow on from each other, make.
 */
const blockOf = (source: SourceText, comments: readonly [FormedComment, ...FormedComment[]]): CommentBlock => {
  const { form, token } = Array.headNonEmpty(comments);
  const { end } = Array.lastNonEmpty(comments).token;
  const written = String.slice(source.text, token.start, end);

  const inSlashes = Array.flatMap(comments, (comment) => {
    return slashesTexts(source.language, comment);
  });

  return {
    end,
    form,
    indent: indentOf(source, token),
    isAlone:
      !DOCUMENTS_BEFORE.test(written) &&
      Array.every(comments, (comment) => {
        return comment.isAlone;
      }),
    line: token.line,
    lineBreak: source.lineBreak,
    start: token.start,
    texts: String.startsWith(written, '/*') ? blockTexts(written) : inSlashes,
    written: String.split(written, LINE_BREAK),
  };
};

/**
 * Comments in their runs: each with those before it that it follows on from.
 */
const runsOf = (comments: readonly [FormedComment, ...FormedComment[]]): readonly (readonly [FormedComment, ...FormedComment[]])[] => {
  const start: readonly [FormedComment, number] = [Array.headNonEmpty(comments), 0];

  const [, numbered] = Array.mapAccum(comments, start, ([previous, run], comment) => {
    const next = followsOn(previous, comment) ? run : run + 1;

    return Tuple.make(Tuple.make(comment, next), {
      comment,
      run: next,
    });
  });

  return pipe(
    numbered,
    Array.groupWith((first, second) => {
      return first.run === second.run;
    }),
    Array.map(
      Array.map(({ comment }) => {
        return comment;
      }),
    ),
  );
};

/**
 * The comments of a file, in their order.
 */
export const commentBlocks = (source: SourceText): readonly CommentBlock[] => {
  const comments = Array.map(source.comments, (token): FormedComment => {
    return {
      form: formOf(token.text),
      isAlone: isAlone(source, token),
      token,
    };
  });

  if (!Array.isReadonlyArrayNonEmpty(comments)) {
    return [];
  }

  return Array.map(runsOf(comments), (run) => {
    return blockOf(source, run);
  });
};
