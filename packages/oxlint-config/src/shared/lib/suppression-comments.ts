import { Array, Function, HashSet, Option, pipe, Predicate, String } from 'effect';

/**
 * A comment of a file: the text between its marks (`//`, `/*` and `*\/`, `#`,
 * `<!--` and `-->`), whether it is a block, and the lines it starts and ends on.
 */
export interface SourceComment {
  readonly firstLine: number;
  readonly isBlock: boolean;
  readonly lastLine: number;
  readonly text: string;
}

/**
 * The kinds of files that differ in the tools that read their comments: the C family with its shaders, Markdown and
 * HTML, TypeScript and JavaScript, shell scripts with YAML and TOML, and stylesheets with JSON.
 */
export type CommentLanguage = 'document' | 'native' | 'script' | 'shell' | 'style';

/**
 * A kind of comment that silences a tool.
 */
interface Suppression {
  /**
   * The kinds of files the tool reads it in.
   */
  readonly languages: readonly CommentLanguage[];
  /**
   * What the tool takes, with the groups `directive`, `names` (the rules it silences) and `reason` (what follows them).
   */
  readonly pattern: RegExp;
  /**
   * How to give its reason, where `…` is the directive as it stands in the
   * comment; {@link REASON_BEFORE} where the reason stands in the comment before.
   */
  readonly remedy: string;
}

/**
 * The form of a comment its tool only takes with nothing else in it, whose reason stands in the comment before.
 */
const REASON_BEFORE = 'Write the reason in a comment of its own, no JSDoc, right before it: its tool takes `…` with nothing else in the comment.';

/**
 * The comments that silence a tool of the repository, each as the tool itself reads
 * it. An end marker (`oxlint-enable`, `NOLINTEND`) is none, since it silences nothing.
 */
const SUPPRESSIONS: readonly Suppression[] = [
  // Oxlint and ESLint.
  {
    languages: ['script'],
    pattern: /^\s*(?<directive>(?:eslint|oxlint)-disable(?:-next-line|-line)?)(?![\w-])(?<names>(?:(?!--)[^])*)(?:--(?<reason>[^]*))?/gu,
    remedy: 'Write `… <rule> -- <reason>`.',
  },
  // React Doctor, which reads lines and not comments, so it also takes marks inside a comment.
  {
    languages: ['script'],
    pattern: /(?:^|\/\/|\/\*)\s*(?<directive>react-doctor-disable(?:-next-line|-line)?)(?![\w-])(?<names>(?:(?!--)[^\n])*)(?:--(?<reason>[^\n]*))?/gu,
    remedy: 'Write `… <rule> -- <reason>`.',
  },
  // TypeScript, which reads the last line of a block and asks for no word's end after the directive.
  {
    languages: ['script'],
    pattern: /(?:^|\n)(?:[^\S\n]|[/*])*(?<directive>@ts-(?:expect-error|ignore|nocheck))(?=[^\n]*$)(?<reason>(?:(?!@effect-diagnostics)[^\n])*)/gu,
    remedy: 'Write `… <reason>`.',
  },
  // The Effect language service, which reads the directive wherever it stands in a comment.
  {
    languages: ['script'],
    pattern: /(?<directive>@effect-diagnostics(?:-next-line)?)(?=[^\n]*:(?:off|skip-file)\b)(?<names>(?:\s+[\w*/-]+:[\w-]+)+)(?<reason>(?:(?!@effect-diagnostics)[^\n])*)/giu,
    remedy: 'Write `… <rule>:off -- <reason>`.',
  },
  // Coverage, which reads the start of a range wherever it stands on a line.
  {
    languages: ['script'],
    pattern: /^\*?\s*(?<directive>(?:[cv]8|istanbul|node:coverage)\s+ignore\s+(?:else|file|if|next))(?!\w)(?<reason>[^]*)/gu,
    remedy: 'Write `… -- <reason>`.',
  },
  {
    languages: ['script'],
    pattern: /(?<directive>(?:[cv]8|istanbul|node:coverage)\s+ignore\s+start)(?!\w)(?<reason>[^\n]*)/gu,
    remedy: 'Write `… -- <reason>`.',
  },
  // Vite and the formatter, which take the bare directive alone.
  {
    languages: ['script'],
    pattern: /^\s*(?<directive>@vite-ignore)\s*$/gu,
    remedy: REASON_BEFORE,
  },
  {
    languages: ['document', 'script', 'shell', 'style'],
    pattern: /^\s*(?<directive>(?:oxfmt|prettier)-ignore(?:-start)?)\s*$/gu,
    remedy: REASON_BEFORE,
  },
  // clang-tidy, which reads the directive wherever it stands on a line, and clang-format.
  {
    languages: ['native'],
    pattern: /(?<directive>NOLINT(?:BEGIN|NEXTLINE)?)(?![A-Z])(?<names>\([^)\n]*\))?(?::(?<reason>(?:(?!NOLINT)[^])*))?/gu,
    remedy: 'Write `…(<check>): <reason>`.',
  },
  {
    languages: ['native'],
    pattern: /^\s?(?<directive>clang-format off)(?::(?<reason>[^]*)|\s*$)/gu,
    remedy: 'Write `// …: <reason>`.',
  },
  // ShellCheck, which reads the shell of a workflow's steps too.
  {
    languages: ['shell'],
    pattern: /^\s*(?<directive>shellcheck\s(?:[^#]*\s)?disable=[\w,-]+)(?<names>[^#]*)(?:#(?<reason>.*))?$/gu,
    remedy: 'Write `… # <reason>`.',
  },
];

/**
 * The words of a text: runs of letters, so punctuation, white space and numbers are none.
 */
const wordsOf = (text: string): readonly string[] => {
  return pipe(
    String.matchAll(String.toLowerCase(text), /\p{L}+/gu),
    Array.fromIterable,
    Array.map(([word]) => {
      return word;
    }),
  );
};

/**
 * Words a tool reads after its directive, which give no reason: `@preserve` keeps a coverage comment in the build.
 */
const TOOL_WORDS: readonly string[] = ['preserve'];

/**
 * Whether a text gives a reason for a directive: at least two words,
 * not all of which the directive and the rules it names say already.
 */
export const givesReason = (text: string, directive: string): boolean => {
  const said = HashSet.fromIterable([...wordsOf(directive), ...TOOL_WORDS]);
  const words = wordsOf(text);

  const isSaidAlready = Array.every(words, (word) => {
    return HashSet.has(said, word);
  });

  return Predicate.isTupleOfAtLeast(words, 2) && !isSaidAlready;
};

/**
 * A comment that silences a tool: the directive, the rules it names, the reason it holds itself, how to give
 * one, and whether its tool takes it with nothing else in the comment.
 */
interface Silencing {
  readonly directive: string;
  readonly names: string;
  readonly reason: string;
  readonly remedy: string;
  readonly standsAlone: boolean;
}

/**
 * How a comment silences the tools that read files of a language, once for each directive it holds.
 */
const silencingsOf = (text: string, language: CommentLanguage): readonly Silencing[] => {
  return Array.flatMap(SUPPRESSIONS, ({ languages, pattern, remedy }) => {
    if (!Array.contains(languages, language)) {
      return [];
    }

    const matches = Array.fromIterable(String.matchAll(text, pattern));

    return Array.map(matches, ({ groups }) => {
      const directive = groups?.directive ?? '';

      return {
        directive,
        names: groups?.names ?? '',
        reason: groups?.reason ?? '',
        remedy: String.replace(remedy, '…', directive),
        standsAlone: remedy === REASON_BEFORE,
      };
    });
  });
};

/**
 * Whether a comment, given by its text, silences a tool that reads files of a language, with a reason or without one.
 */
export const isSuppression = (text: string, language: CommentLanguage): boolean => {
  return Array.isReadonlyArrayNonEmpty(silencingsOf(text, language));
};

/**
 * Whether a comment silences a lint rule: it names the rule, or no rule at all, which silences them all.
 */
export const silencesLintRule = (comment: SourceComment, rule: string): boolean => {
  return Array.some(silencingsOf(comment.text, 'script'), ({ directive, names }) => {
    if (!/^(?:eslint|oxlint)-/u.test(directive)) {
      return false;
    }

    return String.isEmpty(String.trim(names)) || pipe(names, String.includes(rule));
  });
};

/**
 * A comment that ends the reach of a suppression.
 */
const END_MARKER = /^\s*(?:(?:eslint|oxlint)-enable|(?:oxfmt|prettier)-ignore-end|NOLINTEND|clang-format on|(?:[cv]8|istanbul|node:coverage)\s+ignore\s+stop)/u;

/**
 * Whether a comment can hold the reason of the one after it: it ends on its line or the line before, and is neither a
 * JSDoc comment, which describes the code below, nor a directive.
 */
const leadsInto = (comment: SourceComment, next: SourceComment, language: CommentLanguage): boolean => {
  if ((comment.isBlock && String.startsWith(comment.text, '*')) || END_MARKER.test(comment.text)) {
    return false;
  }

  return comment.lastLine >= next.firstLine - 1 && !isSuppression(comment.text, language);
};

/**
 * The text of the comments that lead into the comment at an index, each on the line before the next.
 */
const textBefore = (comments: readonly SourceComment[], index: number, language: CommentLanguage): string => {
  const pair = Option.all([Array.get(comments, index - 1), Array.get(comments, index)]);

  return Option.match(pair, {
    onNone: Function.constant(''),
    onSome: ([comment, next]) => {
      if (!leadsInto(comment, next, language)) {
        return '';
      }

      return `${textBefore(comments, index - 1, language)}\n${comment.text}`;
    },
  });
};

/**
 * A suppression that gives no reason: its comment, its directive and how to give one.
 */
interface UnreasonedSuppression<Comment extends SourceComment> {
  readonly comment: Comment;
  readonly directive: string;
  readonly remedy: string;
}

/**
 * The comments of a file, in their order, that silence a tool and give no reason.
 */
export const unreasonedSuppressions = <Comment extends SourceComment>(comments: readonly Comment[], language: CommentLanguage): readonly UnreasonedSuppression<Comment>[] => {
  return Array.flatMap(comments, (comment, index) => {
    const unreasoned = Array.filter(silencingsOf(comment.text, language), ({ directive, names, reason, standsAlone }) => {
      const given = standsAlone ? textBefore(comments, index, language) : reason;

      return !givesReason(given, `${directive} ${names}`);
    });

    return Array.map(unreasoned, ({ directive, remedy }) => {
      return {
        comment,
        directive,
        remedy,
      };
    });
  });
};
