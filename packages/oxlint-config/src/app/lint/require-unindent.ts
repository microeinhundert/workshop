import { Array, pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * The tag that removes a snippet's indentation, `unindent` of `@studio/effect-kit`.
 */
const UNINDENT_TAG = 'unindent';

/**
 * Text that opens with a space or a tab.
 */
const INDENTED = /^[\t ]/u;

/**
 * Whether a template literal is the template of an `unindent` tag.
 */
const isUnindented = (template: ESTree.TemplateLiteral) => {
  const { parent } = template;

  if (parent.type !== 'TaggedTemplateExpression') {
    return false;
  }

  return parent.tag.type === 'Identifier' && parent.tag.name === UNINDENT_TAG;
};

/**
 * Whether a literal piece of a template starts a line at column 0: a line after one of its line breaks holds text that
 * is not indented, or, when a value follows the piece, its last line is empty and the value opens that line.
 */
const startsColumnZeroLine = (quasi: ESTree.TemplateElement) => {
  const starting = pipe(quasi.value.raw, String.split('\n'), Array.drop(1));

  return Array.some(starting, (line, index) => {
    if (String.isNonEmpty(line)) {
      return !INDENTED.test(line);
    }

    return !quasi.tail && index === Array.length(starting) - 1;
  });
};

/**
 * Requires a multi-line template literal to be indented with the code around it: a line at column 0 breaks the
 * surrounding indentation. Indent the snippet with its code and tag it with `unindent` from `@studio/effect-kit`, which
 * removes that indentation again (`@studio/oxlint-config`, which `@studio/effect-kit` lints with, indents its snippets
 * where the indentation does not matter).
 */
export const requireUnindent = defineRule({
  create: (context) => {
    return {
      TemplateLiteral: (node) => {
        if (isUnindented(node) || !Array.some(node.quasis, startsColumnZeroLine)) {
          return;
        }

        context.report({
          messageId: 'columnZeroLine',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require multi-line template literals to be indented with their code, through the `unindent` tag of `@studio/effect-kit`.',
    },
    messages: {
      columnZeroLine: 'This template literal continues at column 0. Indent its lines with the surrounding code and tag it with `unindent` from `@studio/effect-kit`, which removes that indentation.',
    },
    type: 'suggestion',
  },
});
