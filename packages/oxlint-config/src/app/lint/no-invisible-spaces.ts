import { Array, Function, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * The characters that print as a space or as nothing, so a reader cannot tell them from a plain space or from no
 * character: the no-break spaces (U+00A0, U+202F, U+2007), the other Unicode spaces (U+1680, U+2000–U+200A, U+205F,
 * U+3000), the line and paragraph separators (U+2028, U+2029) and the zero-width characters (U+180E, U+200B, U+2060,
 * U+FEFF).
 */
const INVISIBLE_SPACE = /[\u00A0\u1680\u180E\u2000-\u200B\u2028\u2029\u202F\u205F\u2060\u3000\uFEFF]/gu;

/**
 * An invisible space in the source: its index there and its code point as four hexadecimal digits (`00A0`).
 */
interface InvisibleSpace {
  readonly hex: string;
  readonly index: number;
}

/**
 * The code point of a character as four upper-case hexadecimal digits, as an escape writes it.
 */
const hexOf = (character: string): string => {
  const codePoint = Option.getOrElse(String.codePointAt(character, 0), Function.constant(0));

  return pipe(codePoint.toString(16), String.toUpperCase, String.padStart(4, '0'));
};

/**
 * The invisible spaces of the source within `range`, with their indexes in the source.
 */
const invisibleSpaces = (source: string, range: readonly [number, number]): readonly InvisibleSpace[] => {
  const matches = pipe(source, String.slice(range[0], range[1]), String.matchAll(INVISIBLE_SPACE), Array.fromIterable);

  return Array.map(matches, (match) => {
    return {
      hex: hexOf(match[0]),
      index: range[0] + (match.index ?? 0),
    };
  });
};

/**
 * A stretch of source the rule reads.
 */
interface Stretch {
  /**
   * Whether an escape means the same character there, as in a string, template or regular expression.
   */
  readonly escapable: boolean;
  /**
   * The stretch's range in the source.
   */
  readonly range: readonly [number, number];
  /**
   * Where a report points: the node whose text it is or, for a comment, its location.
   */
  readonly target:
    | {
        readonly loc: ESTree.Comment['loc'];
      }
    | {
        readonly node: ESTree.Node;
      };
}

/**
 * The stretch of a node's text.
 */
const nodeStretch = (node: ESTree.Node, escapable: boolean): Stretch => {
  return {
    escapable,
    range: node.range,
    target: {
      node,
    },
  };
};

/**
 * The stretch of a comment, which no escape writes.
 */
const commentStretch = (comment: ESTree.Comment): Stretch => {
  return {
    escapable: false,
    range: comment.range,
    target: {
      loc: comment.loc,
    },
  };
};

/**
 * Reports each invisible space of the stretch; the fix writes it as its escape where the stretch is `escapable`.
 */
const reportSpaces = (context: Context, { escapable, range, target }: Stretch): void => {
  Array.forEach(invisibleSpaces(context.sourceCode.text, range), (space) => {
    context.report({
      ...target,
      data: {
        codePoint: `U+${space.hex}`,
        escape: `\\u${space.hex}`,
      },
      fix: (fixer) => {
        if (!escapable) {
          return null;
        }

        return fixer.replaceTextRange([space.index, space.index + 1], `\\u${space.hex}`);
      },
      messageId: 'invisibleSpace',
    });
  });
};

/**
 * Rejects a character that prints as a space or as nothing (`INVISIBLE_SPACE`, such as the no-break space U+00A0 that
 * `Intl` puts in formatted sizes and dates) written as itself in a string, template, regular expression, JSX text or
 * comment: the source then hides what a test compares, and a text search or `sed` on the visible text silently matches
 * nothing. Write it as its escape (`'2.3\u00A0MiB'`), which the fix does in a string, template or regular expression.
 */
export const noInvisibleSpaces = defineRule({
  create: (context) => {
    /**
     * Reports each invisible space of the stretch.
     */
    const report = (stretch: Stretch): void => {
      reportSpaces(context, stretch);
    };

    return {
      JSXText: (node) => {
        report(nodeStretch(node, false));
      },
      Literal: (node) => {
        if (Predicate.isString(node.value) || Predicate.isRegExp(node.value)) {
          report(nodeStretch(node, true));
        }
      },
      Program: () => {
        Array.forEach(Array.map(context.sourceCode.getAllComments(), commentStretch), report);
      },
      TemplateElement: (node) => {
        report(nodeStretch(node, true));
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow characters that print as a space or as nothing written as themselves; write them as their escape, such as `\\u00A0`.',
    },
    fixable: 'code',
    messages: {
      invisibleSpace: 'This text holds the invisible character {{codePoint}}, which reads as a plain space or as nothing: write it as its escape (`{{escape}}`), so the source shows what it holds.',
    },
    type: 'suggestion',
  },
});
