import { Array, Function, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo } from '../../shared/lib/references.ts';
import { createScope, returnedExpressions, type Scope } from '../../shared/lib/result-functions.ts';
import { unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';

/**
 * The helpers of the installed `effect` whose callback is a `Filter`, a function returning a `Result`, read from their
 * signatures in `Array.ts`, `Chunk.ts`, `HashMap.ts`, `Iterable.ts`, `Option.ts`, `Record.ts`, `Stream.ts` and the
 * other modules whose overloads take `Filter.Filter<…>` or `(…) => Result<…>`. `Record.filter` and `HashMap.filter` take
 * a predicate and are not among them.
 */
const FILTER_HELPERS: readonly string[] = [
  'Arbitrary.filterMap',
  'Array.dropWhileFilter',
  'Array.filterMap',
  'Array.partition',
  'Array.takeWhileFilter',
  'Channel.filterMap',
  'Channel.filterMapArray',
  'Chunk.filterMap',
  'Chunk.filterMapWhile',
  'Chunk.partition',
  'Effect.filterMap',
  'Effect.filterMapOrFail',
  'HashMap.filterMap',
  'Iterable.filterMap',
  'Iterable.filterMapWhile',
  'Option.filterMap',
  'Option.partitionMap',
  'Record.filterMap',
  'Record.partition',
  'Stream.dropWhileFilter',
  'Stream.filterMap',
  'Stream.takeWhileFilter',
  'Trie.filterMap',
  'TxHashMap.filterMap',
];

/**
 * The calls of `effect`'s `Option` module that return an `Option`, with the number of arguments of their data-first
 * form: a call with fewer is the data-last form, which returns a function.
 */
const OPTION_CALLS: readonly (readonly [string, number])[] = [
  ['Option.andThen', 2],
  ['Option.filter', 2],
  ['Option.filterMap', 2],
  ['Option.flatMap', 2],
  ['Option.flatMapNullishOr', 2],
  ['Option.flatten', 1],
  ['Option.fromIterable', 1],
  ['Option.fromNullOr', 1],
  ['Option.fromNullishOr', 1],
  ['Option.fromUndefinedOr', 1],
  ['Option.getFailure', 1],
  ['Option.getSuccess', 1],
  ['Option.liftPredicate', 2],
  ['Option.map', 2],
  ['Option.none', 0],
  ['Option.orElse', 2],
  ['Option.orElseSome', 2],
  ['Option.some', 1],
];

/**
 * The `Option` calls a returned expression comes down to: the expression itself, or the branches of a conditional,
 * looked through parentheses and type assertions.
 */
const returnedBranches = (expression: ESTree.Node): readonly ESTree.Node[] => {
  const inner = unwrapTypedExpression(expression);

  return Match.value(inner).pipe(
    Match.withReturnType<readonly ESTree.Node[]>(),
    Match.discriminator('type')('ConditionalExpression', ({ alternate, consequent }) => {
      return [...returnedBranches(consequent), ...returnedBranches(alternate)];
    }),
    Match.orElse((other) => {
      return [other];
    }),
  );
};

/**
 * Whether a call is of an `Option` function in its data-first form.
 */
const isOptionConstruction = (scope: Scope, call: ESTree.CallExpression): boolean => {
  return Array.some(OPTION_CALLS, ([path, arity]) => {
    return call.arguments.length >= arity && isReferenceTo(scope.references, call.callee, [path]);
  });
};

/**
 * Whether a step of a pipe is a call of an `Option` function, in its data-last form.
 */
const isOptionStep = (scope: Scope, step: ESTree.Node): boolean => {
  return (
    step.type === 'CallExpression' &&
    Array.some(OPTION_CALLS, ([path]) => {
      return isReferenceTo(scope.references, step.callee, [path]);
    })
  );
};

/**
 * Whether a call is a pipe whose last step is a call of `Option` that takes the value of the pipe.
 */
const isPipeIntoOption = (scope: Scope, call: ESTree.CallExpression): boolean => {
  return pipe(
    pipeCall(scope.references, call),
    Option.flatMap(({ steps }) => {
      return Array.last(steps);
    }),
    Option.exists((step) => {
      return isOptionStep(scope, step);
    }),
  );
};

/**
 * Whether an expression is a call of `Option` that returns an `Option`, or a `pipe` whose last step is one.
 */
const isOptionCall = (scope: Scope, expression: ESTree.Node): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return isOptionConstruction(scope, call) || isPipeIntoOption(scope, call);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The function a call of a `Filter` helper passes as its callback: the first function argument, which is the first
 * argument of the data-last form and the second of the data-first one.
 */
const callbackOf = (call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  return Array.findFirst(call.arguments, isRuntimeFunction);
};

/**
 * Bans a callback of a helper that takes a `Filter` (`Array.filterMap`, `Record.partition`, `Option.filterMap`, …) that
 * returns an `Option`. In Effect 4 the callback returns a `Result`: `Result.succeed(value)` keeps the item and
 * `Result.failVoid` drops it. An `Option` still type-checks and then filters wrongly.
 */
export const noOptionFilterCallback = defineRule({
  create: (context) => {
    const scope = createScope(context);

    return {
      CallExpression: (call) => {
        if (!isReferenceTo(scope.references, call.callee, FILTER_HELPERS)) {
          return;
        }

        pipe(
          callbackOf(call),
          Option.map((filter) => {
            return Array.flatMap(returnedExpressions(scope, filter), returnedBranches);
          }),
          Option.getOrElse(Array.empty<ESTree.Node>),
          Array.filter((returned) => {
            return isOptionCall(scope, returned);
          }),
          Array.forEach((returned) => {
            context.report({
              data: {
                helper: context.sourceCode.getText(call.callee),
              },
              messageId: 'optionFilterCallback',
              node: returned,
            });
          }),
        );
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow returning an Option from the callback of a helper that takes a Filter; return a Result.',
    },
    messages: {
      optionFilterCallback: 'The callback of `{{helper}}` returns a `Result` in Effect 4, and an `Option` type-checks but filters wrongly. Return `Result.succeed(value)` to keep an item and `Result.failVoid` to drop it.',
    },
    type: 'problem',
  },
});
