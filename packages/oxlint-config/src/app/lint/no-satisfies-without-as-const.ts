import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isConstAssertion, isTypeAssertion } from '../../shared/lib/type-assertions.ts';

/**
 * Whether an expression is a `const` assertion, in either syntax.
 */
const isConstAsserted = (expression: ESTree.Expression): expression is ESTree.TSAsExpression | ESTree.TSTypeAssertion => {
  return isTypeAssertion(expression) && isConstAssertion(expression);
};

/**
 * Rejects a `satisfies` that does not check a `const` assertion: a value is typed by
 * annotating its binding (`const x: T = …`) or by its function's return type, and
 * `as const satisfies T` is kept for a value whose literal types are read downstream.
 */
export const noSatisfiesWithoutAsConst = defineRule({
  create: (context) => {
    return {
      TSSatisfiesExpression: (node) => {
        if (isConstAsserted(node.expression)) {
          return;
        }

        context.report({
          messageId: 'satisfies',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow `satisfies` except on an `as const` assertion; type a value by annotation or a return type.',
    },
    messages: {
      satisfies: 'Do not type a value with `satisfies`. Annotate its binding (`const value: Type = …`) or declare the return type of its function; `satisfies` is kept for `as const satisfies Type`, where the literal types are read downstream.',
    },
    type: 'suggestion',
  },
});
