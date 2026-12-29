import { Array, Function, Number, Option, pipe, String, Tuple } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import type { CommentLine } from '../../shared/lib/comment-units.ts';
import { COMMENT_WIDTH, overWidthLines, rewrapLines, strayLines } from '../../shared/lib/comment-wrap.ts';
import { isSuppression } from '../../shared/lib/suppression-comments.ts';

/**
 * A JSDoc body line: the asterisk that frames it, with the space after it, and its text.
 */
const JSDOC_LINE = /^(\s*\*)( ?)(.*)$/u;

/**
 * A line comment: the slashes that open it, with the space after them, and its text.
 */
const LINE_COMMENT = /^(\s*\/\/)( ?)(.*)$/u;

/**
 * Comments that instruct a tool and are not prose, beside those that silence one ({@link isSuppression}): the end of
 * such a comment's reach, a region marker, a triple-slash directive and the directives of tools the list does not hold.
 */
const DIRECTIVE = /^(?:\/|\s*(?:@ts-|#(?:end)?region|biome|c8|eslint|global |istanbul|jshint|oxlint|prettier|sourceMappingURL|tslint|v8))/u;

/**
 * A comment body that is checked, with how it is replaced once its paragraphs are balanced.
 */
interface Body {
  /**
   * The physical line the first body line is on.
   */
  readonly firstLine: number;
  /**
   * The lines of the body.
   */
  readonly lines: readonly CommentLine[];
  /**
   * The range of the source that the rewrapped lines replace, and the text that replaces it.
   */
  readonly replace: (rewrapped: readonly string[]) => {
    readonly range: readonly [number, number];
    readonly text: string;
  };
}

/**
 * Whether only white space stands in a line between two columns.
 */
const isBlankBetween = (line: string, from: number, to: number): boolean => {
  return pipe(line, String.slice(from, to), String.trim, String.isEmpty);
};

/**
 * Whether only white space stands before a comment on its line, and after it on its
 * last line: a comment that has the line to itself, and that a fix may fill again.
 */
const hasItsLine = (context: Context, comment: ESTree.Comment): boolean => {
  const { lines } = context.sourceCode;
  const { end, start } = comment.loc;

  const startsLine = Option.exists(Array.get(lines, start.line - 1), (line) => {
    return isBlankBetween(line, 0, start.column);
  });

  const endsLine = Option.exists(Array.get(lines, end.line - 1), (line) => {
    return isBlankBetween(line, end.column, String.length(line));
  });

  return startsLine && endsLine;
};

/**
 * The physical lines a comment spans.
 */
const physicalLines = (context: Context, comment: ESTree.Comment): readonly string[] => {
  const fromStart = Array.drop(context.sourceCode.lines, comment.loc.start.line - 1);

  return Array.take(fromStart, comment.loc.end.line - comment.loc.start.line + 1);
};

/**
 * The body line a physical line makes under a frame pattern, or none where the line does not fit the pattern.
 */
const bodyLine = (pattern: RegExp, line: string): Option.Option<CommentLine> => {
  return Option.flatMap(String.match(line, pattern), ([, marker, space, text]) => {
    return Option.all([Option.fromUndefinedOr(marker), Option.fromUndefinedOr(space), Option.fromUndefinedOr(text)]).pipe(
      Option.map(([framing, spacing, said]) => {
        return {
          frame: String.concat(framing, spacing),
          text: said,
        };
      }),
    );
  });
};

/**
 * Whether a comment is a JSDoc block that has its lines to itself.
 */
const isOwnJsdoc = (context: Context, comment: ESTree.Comment): boolean => {
  if (comment.type !== 'Block' || !String.startsWith(comment.value, '*')) {
    return false;
  }

  return hasItsLine(context, comment);
};

/**
 * The body of a multi-line JSDoc comment that has its lines to itself: the lines between its opening `/**` and its
 * closing `*\/`, each framed by an asterisk. Replaces the comment from its first character to its last.
 */
const jsdocBody = (context: Context, comment: ESTree.Comment): Option.Option<Body> => {
  const physical = physicalLines(context, comment);

  if (!isOwnJsdoc(context, comment) || !Array.isReadonlyArrayNonEmpty(physical)) {
    return Option.none();
  }

  const middle = pipe(physical, Array.initNonEmpty, Array.drop(1));
  const closing = Array.lastNonEmpty(physical);

  const lines = Array.flatMap(middle, (line) => {
    return Option.toArray(bodyLine(JSDOC_LINE, line));
  });

  if (String.trim(Array.headNonEmpty(physical)) !== '/**' || String.trim(closing) !== '*/' || Array.length(lines) !== Array.length(middle)) {
    return Option.none();
  }

  return Option.some({
    firstLine: comment.loc.start.line + 1,
    lines,
    replace: (rewrapped) => {
      return {
        range: comment.range,
        text: Array.join(['/**', ...rewrapped, closing], '\n'),
      };
    },
  });
};

/**
 * Whether a comment is a line comment that is prose and has its line
 * to itself: not a directive, which the checks of other tools read.
 */
const isOwnProse = (context: Context, comment: ESTree.Comment): boolean => {
  if (comment.type !== 'Line' || DIRECTIVE.test(comment.value) || isSuppression(comment.value, 'script')) {
    return false;
  }

  return hasItsLine(context, comment);
};

/**
 * Whether a line comment follows another on the next line, in the same column: both are lines of one paragraph.
 */
const followsOn = (previous: ESTree.Comment, comment: ESTree.Comment): boolean => {
  return comment.loc.start.line === previous.loc.end.line + 1 && comment.loc.start.column === previous.loc.start.column;
};

/**
 * The runs of line comments that have their lines to themselves and follow on from each other: each comment is numbered
 * with the run it belongs to, and the comments of one number make a run.
 */
const lineCommentRuns = (context: Context, comments: readonly ESTree.Comment[]): readonly (readonly ESTree.Comment[])[] => {
  const prose = Array.filter(comments, (comment) => {
    return isOwnProse(context, comment);
  });

  const start: readonly [Option.Option<ESTree.Comment>, number] = [Option.none(), 0];

  const [, numbered] = Array.mapAccum(prose, start, ([previous, run], comment) => {
    const continuing = Option.exists(previous, (earlier) => {
      return followsOn(earlier, comment);
    });

    const next = continuing ? run : run + 1;

    return Tuple.make(Tuple.make(Option.some(comment), next), Tuple.make(next, comment));
  });

  if (!Array.isReadonlyArrayNonEmpty(numbered)) {
    return [];
  }

  return Array.map(
    Array.groupWith(numbered, ([first], [second]) => {
      return first === second;
    }),
    Array.map(Tuple.get(1)),
  );
};

/**
 * The body line of a line comment, from the physical line it is on.
 */
const lineCommentLine = (context: Context, comment: ESTree.Comment): Option.Option<CommentLine> => {
  const physical = Array.get(context.sourceCode.lines, comment.loc.start.line - 1);

  return Option.flatMap(physical, (line) => {
    return bodyLine(LINE_COMMENT, line);
  });
};

/**
 * The body lines of a run of line comments, framed by their slashes.
 */
const lineCommentLines = (context: Context, run: readonly ESTree.Comment[]): readonly CommentLine[] => {
  return Array.flatMap(run, (comment) => {
    return Option.toArray(lineCommentLine(context, comment));
  });
};

/**
 * The text a run of line comments is replaced by: the rewrapped lines,
 * the first without the indentation that stands before the run's range.
 */
const runText = (rewrapped: readonly string[], indent: number): string => {
  return pipe(
    rewrapped,
    Array.map((line, index) => {
      if (index === 0) {
        return String.slice(line, indent);
      }

      return line;
    }),
    Array.join('\n'),
  );
};

/**
 * The body of a run of line comments: each comment's line, framed by its slashes.
 * Replaces the run from the first character of its first comment to the last of its last.
 */
const lineCommentBody = (context: Context, run: readonly ESTree.Comment[]): Option.Option<Body> => {
  const first = Array.head(run);
  const last = Array.last(run);
  const lines = lineCommentLines(context, run);

  if (Option.isNone(first) || Option.isNone(last) || Array.length(lines) !== Array.length(run)) {
    return Option.none();
  }

  return Option.some({
    firstLine: first.value.loc.start.line,
    lines,
    replace: (rewrapped) => {
      return {
        range: [first.value.range[0], last.value.range[1]],
        text: runText(rewrapped, first.value.loc.start.column),
      };
    },
  });
};

/**
 * What is wrong with a body, with the index of the line it is reported at.
 */
interface Problem {
  readonly index: number;
  readonly messageId: 'stray' | 'tooWide';
}

/**
 * What is wrong with a body: a line past the width that a break
 * could shorten, or else a stray line at the end of a paragraph.
 */
const problemOf = ({ lines }: Body): Option.Option<Problem> => {
  const wide = Option.map(Array.head(overWidthLines(lines)), (index): Problem => {
    return {
      index,
      messageId: 'tooWide',
    };
  });

  return Option.orElse(wide, () => {
    return Option.map(Array.head(strayLines(lines)), (index): Problem => {
      return {
        index,
        messageId: 'stray',
      };
    });
  });
};

/**
 * A line of the source from its first column to the width, or to its end where it is shorter.
 */
const lineSpan = (context: Context, line: number) => {
  const length = Option.match(Array.get(context.sourceCode.lines, line - 1), {
    onNone: Function.constant(0),
    onSome: String.length,
  });

  return {
    end: {
      column: Number.min(COMMENT_WIDTH, length),
      line,
    },
    start: {
      column: 0,
      line,
    },
  };
};

/**
 * Reports the body when a paragraph of it is too wide or ends
 * in a stray line, with the fix that balances its paragraphs.
 */
const checkBody = (context: Context, body: Body): void => {
  const problem = problemOf(body);

  if (Option.isNone(problem)) {
    return;
  }

  const { index, messageId } = problem.value;

  context.report({
    data: {
      width: COMMENT_WIDTH,
    },
    fix: (fixer) => {
      const { range, text } = body.replace(rewrapLines(body.lines));

      return fixer.replaceTextRange([range[0], range[1]], text);
    },
    loc: lineSpan(context, body.firstLine + index),
    messageId,
  });
};

/**
 * The bodies of the comments of a file that are checked: its JSDoc comments and its runs of line comments.
 */
const commentBodies = (context: Context): readonly Body[] => {
  const comments = context.sourceCode.getAllComments();

  const jsdocs = Array.flatMap(comments, (comment) => {
    return Option.toArray(jsdocBody(context, comment));
  });

  const runs = Array.flatMap(lineCommentRuns(context, comments), (run) => {
    return Option.toArray(lineCommentBody(context, run));
  });

  return Array.appendAll(jsdocs, runs);
};

/**
 * Requires the lines of a comment to stay within {@link COMMENT_WIDTH} columns, the width the prose of
 * the repository is wrapped at, and the last line of a paragraph to be no stray: at least half as wide
 * as the widest, where other breaks can make it so. The formatter leaves both alone in a comment. The
 * fix balances the paragraph, list item or tag; a line that is one word (an address), a code fence, an
 * `@example`, a table, a heading, aligned columns, a comment after code and a directive are left alone.
 */
export const commentWrap = defineRule({
  create: (context) => {
    return {
      Program: () => {
        Array.forEach(commentBodies(context), (body) => {
          checkBody(context, body);
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the lines of a comment to stay within 120 columns and to end near each other; the fix balances the paragraph.',
    },
    fixable: 'code',
    messages: {
      stray: 'This line ends its paragraph with less than half the width of the widest line. `lint --fix` breaks the paragraph into lines of about one width; do not balance it by hand.',
      tooWide: 'This comment line is past {{width}} columns. Wrap the comment at {{width}} columns; `lint --fix` balances its paragraph, then run `vp fmt` (the formatter cannot rewrap a comment). After a rename that changed the width of comments, run both.',
    },
    type: 'suggestion',
  },
});
