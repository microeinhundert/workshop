import { Predicate } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';

/**
 * Rejects `return condition ? a : b`, also behind parentheses, `as`, `satisfies` or `!`; the exceptional branch
 * returns early and the happy path last.
 */
export const noReturnTernary = defineRule({
  create: (context) => {
    return {
      ReturnStatement: (node) => {
        if (Predicate.isNull(node.argument) || unwrapTypedExpression(node.argument).type !== 'ConditionalExpression') {
          return;
        }

        context.report({
          messageId: 'noReturnTernary',
          node: node.argument,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow returning a conditional expression; return the exceptional branch early and the happy path last.',
    },
    messages: {
      noReturnTernary:
        'Return the exceptional branch early and the happy path last instead of returning a ternary: for a two-way return, `if (condition) { return a; } return b;`; for a literal union, `Match.value(x).pipe(Match.when(literal, …), Match.orElse(…))`.',
    },
    type: 'suggestion',
  },
});
