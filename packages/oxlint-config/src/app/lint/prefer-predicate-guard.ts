import { Function, Match, Option, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { binaryGuard, ERROR_GUARD } from '../../shared/lib/effect/predicate-guards.ts';
import { isPairHalf, pairedGuard } from '../../shared/lib/effect/predicate-pairs.ts';

/**
 * The guard as it is written at the call: with the value, except where it already carries its arguments.
 */
const withArgument = (guard: string): string => {
  return Match.value(guard).pipe(
    Match.when(String.includes('('), (written: string) => {
      return written;
    }),
    Match.orElse((bare) => {
      return `${bare}(value)`;
    }),
  );
};

/**
 * Requires the guards of `effect/Predicate` for the checks they stand for: a comparison with `null` or
 * `undefined`, a `typeof` comparison, `'key' in value`, and `instanceof` of `Error`, `Date`, `RegExp`,
 * `Map` or `Set`. For an error in source it names `thrownError` of `@microeinhundert/effect-kit`,
 * since the guard throws for some thrown values (`house/no-predicate-is-error`).
 *
 * Narrowing differs a little from the checks: `isObjectOrArray` narrows to a record or an
 * array of unknowns where `typeof x === 'object' && x !== null` keeps the declared object
 * type, and `hasProperty(x, 'key')` narrows to `x` with an `unknown` `key`, where `'key' in x`
 * keeps the union members that declare `key`. The type check shows where that matters.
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
              guard: withArgument(name),
            },
            messageId: name === ERROR_GUARD ? 'useThrownError' : 'useGuard',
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
      useGuard: "Use `{{guard}}` from `effect` instead of this check. A check that an object has or lacks a key is `Predicate.hasProperty(value, 'key')`.",
      useThrownError:
        'Ask a thrown value for its error with `thrownError(value)` of `@microeinhundert/effect-kit`, which never throws and gives the name and message. `{{guard}}` of `effect` stands for this check in a test and in a module exempt from `house/no-predicate-is-error`, which reports it in any other source.',
    },
    type: 'suggestion',
  },
});
