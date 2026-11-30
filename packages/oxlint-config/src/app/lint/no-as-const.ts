import { type Context, defineRule } from 'vite-plus/lint/plugins';

import { isConstAssertion, type TypeAssertion } from '../../shared/lib/type-assertions.ts';

/**
 * Whether a node is the expression a `satisfies` checks: `value as const satisfies Type`, the one form a value whose
 * literal types are read downstream is checked against a type in (`studio/no-satisfies-without-as-const`).
 */
const isSatisfiesOperand = (node: TypeAssertion): boolean => {
  return node.parent.type === 'TSSatisfiesExpression' && node.parent.expression === node;
};

/**
 * Reports a `const` assertion, in either syntax, unless a `satisfies` checks it.
 */
const reportConstAssertion = (context: Context, node: TypeAssertion) => {
  if (!isConstAssertion(node) || isSatisfiesOperand(node)) {
    return;
  }

  context.report({
    messageId: node.parent.type === 'CallExpression' && node.parent.arguments.includes(node) ? 'asConstArgument' : 'asConst',
    node,
  });
};

/**
 * Rejects `as const` and `<const>value`: a tuple is built with `Tuple.make`, a list of literals is the `literals` of its
 * `Schema.Literals`, and a value with literal fields is built by its schema's `make` or typed by its schema. A value
 * checked against a type while its literal types are kept is written `as const satisfies Type`.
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
      asConstArgument: "Do not assert `as const` on an argument. Name the literal type as a type argument instead: `Function.constant<'x'>('x')` rather than `Function.constant('x' as const)`.",
    },
    type: 'suggestion',
  },
});
