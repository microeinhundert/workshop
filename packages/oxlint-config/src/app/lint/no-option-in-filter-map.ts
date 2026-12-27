import { Array, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { callReturnsOptionFunction, isOptionExpression, OPTION_FUNCTIONS } from '../../shared/lib/effect/option-values.ts';
import { createScope, type Scope } from '../../shared/lib/effect/result-functions.ts';
import { isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { isReferenceTo } from '../../shared/lib/references.ts';
import { returnedExpressions } from '../../shared/lib/returned-expressions.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The `filterMap` functions of `effect` that take a `Filter`, a function that returns a `Result`, and keep the
 * successes: every `filterMap` of the installed `effect` but those of `effect/cli` (`Argument`, `Flag`, `Param`), which
 * take a function that returns an `Option`. The filter is the last argument in the data-first and the data-last form.
 */
const RESULT_FILTER_MAPS: readonly string[] = [
  'Arbitrary.filterMap',
  'Array.filterMap',
  'Channel.filterMap',
  'Chunk.filterMap',
  'Effect.filterMap',
  'HashMap.filterMap',
  'Iterable.filterMap',
  'Option.filterMap',
  'Record.filterMap',
  'Stream.filterMap',
  'Trie.filterMap',
  'TxHashMap.filterMap',
];

/**
 * Whether a filter, as the syntax shows it, returns an `Option`: an `Option` function passed by reference, a call that
 * returns a function that returns one, or a function one of whose returns is an `Option`.
 */
const returnsOption = (scope: Scope, filter: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(filter)).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return callReturnsOptionFunction(scope.references, call);
    }),
    Match.when(isRuntimeFunction, (fn) => {
      return Array.some(returnedExpressions(scope, fn), (expression) => {
        return isOptionExpression(scope.references, expression);
      });
    }),
    Match.orElse((node) => {
      return isReferenceTo(scope.references, node, OPTION_FUNCTIONS);
    }),
  );
};

/**
 * Reports a filter that returns an `Option` passed to a `filterMap` of `effect` that takes a `Filter`, which returns a
 * `Result`: `Array.filterMap` and the `filterMap` of every other collection, `Effect`, `Stream`, `Channel`, `Option`
 * and `Arbitrary`. At runtime an `Option` is no `Result` and raises no error: most of them keep an element only on a
 * successful `Result`, so they drop every element, and `Channel.filterMap` drops one only on a failed `Result`, so it
 * passes `undefined` on in its place; the type check catches it only where it runs. The filter returns an `Option` when
 * it is an `Option` function passed by reference (`Option.some`, `Option.fromNullishOr`, …), a lift into `Option`
 * (`Option.liftPredicate(predicate)`, `Option.liftNullishOr(f)`, `Option.liftThrowable(f)`), the data-last form of a
 * dual `Option` function (`Option.map(f)`), or a function one of whose returns is a call of an `Option` constructor
 * (`Option.some(x)`, `Option.none()`, `Option.map(option, f)`, …) or an `Option` value; returns of the functions nested
 * in it do not count. A filter wrapped with `Filter.fromPredicateOption` is a `Filter`.
 */
export const noOptionInFilterMap = defineRule({
  create: (context) => {
    const scope = createScope(context);

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(scope.references, node.callee, RESULT_FILTER_MAPS)) {
          return;
        }

        const optionFilter = Option.filter(Array.last(node.arguments), (filter) => {
          return returnsOption(scope, filter);
        });

        if (Option.isNone(optionFilter)) {
          return;
        }

        context.report({
          data: {
            callee: context.sourceCode.getText(node.callee),
          },
          messageId: 'optionFilter',
          node: optionFilter.value,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a filter that returns an `Option` in a `filterMap` of `effect` that takes a `Filter`, which drops every element or passes `undefined` on.',
    },
    messages: {
      optionFilter:
        '`{{callee}}` takes a `Filter`, a function that returns a `Result` (`Result.succeed(value)` keeps the value, `Result.failVoid` drops the element), and reads an `Option` as no success: it drops every element (`Channel.filterMap` passes `undefined` on in its place). Return a `Result`, wrap the function with `Filter.fromPredicateOption`, or map to Options and keep the `Some`s with `Array.getSomes(Array.map(…))`.',
    },
    type: 'problem',
  },
});
