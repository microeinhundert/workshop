import { Function, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { binaryGuard, isPairHalf, pairedGuard } from '../shared/predicate-guards.ts';

/**
 * Requires the guards of `effect/Predicate` for the checks they stand for: a comparison with `null` or `undefined`, a
 * `typeof` comparison, `'key' in value`, and `instanceof` of `Error`, `Date`, `RegExp`, `Map`, `Set` or `Promise`.
 */
export const preferPredicateGuard = defineRule({
  create: (context) => {
    /**
     * Reports a node with the guard that replaces it, when it has one.
     */
    const report = (node: ESTree.Node, guard: Option.Option<string>) => {
      Option.match(guard, {
        onNone: Function.constVoid,
        onSome: (name) => {
          context.report({
            data: {
              guard: name,
            },
            messageId: 'useGuard',
            node,
          });
        },
      });
    };

    return {
      BinaryExpression: (node) => {
        report(node, isPairHalf(context, node) ? Option.none() : binaryGuard(context, node));
      },
      LogicalExpression: (node) => {
        report(node, pairedGuard(context, node));
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the guards of effect/Predicate instead of hand-written null, undefined, typeof, in and instanceof checks.',
    },
    messages: {
      useGuard: 'Use `{{guard}}(value)` from `effect` instead of this check; it narrows the same way.',
    },
    type: 'suggestion',
  },
});
