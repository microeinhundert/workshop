import { Array } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { unwrapParentheses } from '../shared/parentheses.ts';

/**
 * Whether an expression is an object literal without properties.
 */
const isEmptyObjectExpression = (node: ESTree.Expression): boolean => {
  return node.type === 'ObjectExpression' && Array.isReadonlyArrayEmpty(node.properties);
};

/**
 * Whether a spread argument is a conditional expression with an empty object literal in either branch.
 */
const isConditionalEmptyObjectSpread = (node: ESTree.Expression): boolean => {
  const conditional = unwrapParentheses(node);

  return conditional.type === 'ConditionalExpression' && (isEmptyObjectExpression(conditional.consequent) || isEmptyObjectExpression(conditional.alternate));
};

/**
 * Bans conditional empty-object spreads without changing their omission semantics.
 */
export const noConditionalEmptyObjectSpread = defineRule({
  create: (context) => {
    return {
      SpreadElement: (node) => {
        if (node.parent.type !== 'ObjectExpression' || !isConditionalEmptyObjectSpread(node.argument)) {
          return;
        }

        context.report({ messageId: 'avoid', node });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow object spreads that conditionally spread an empty object to omit fields.',
    },
    messages: {
      avoid: 'This conditional spread hides property omission behind an empty object. Build the object in separate statements and add the property only when present.',
    },
    type: 'suggestion',
  },
});
