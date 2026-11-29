import { type Context, defineRule } from 'vite-plus/lint/plugins';

import { isConstAssertion, type TypeAssertion } from '../../shared/lib/type-assertions.ts';

/**
 * Reports a `const` assertion, in either syntax.
 */
const reportConstAssertion = (context: Context, node: TypeAssertion) => {
  if (!isConstAssertion(node)) {
    return;
  }

  context.report({
    messageId: 'asConst',
    node,
  });
};

/**
 * Rejects `as const` and `<const>value`: a tuple is built with `Tuple.make`, a list of literals is the `literals` of its
 * `Schema.Literals`, and a value with literal fields is built by its schema's `make` or typed by its schema.
 */
export const noAsConst = defineRule({
  create: (context) => {
    return {
      TSAsExpression: (node) => {
        reportConstAssertion(context, node);
      },
      TSTypeAssertion: (node) => {
        reportConstAssertion(context, node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow `as const` and `<const>value`; build tuples with `Tuple.make` and literal values through their schema.',
    },
    messages: {
      asConst:
        'Do not assert `as const`. Build a tuple or a fixed list with `Tuple.make(…)` from `effect`, read a list of literals from its `Schema.Literals(…).literals`, build a value with literal fields with its schema’s `make` (or type it by its schema), and drop it where a `const` binding already has the literal type.',
    },
    type: 'suggestion',
  },
});
