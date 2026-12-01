import { Array, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { isReferenceTo } from '../../shared/lib/references.ts';
import { createScope, returnedExpressions, type Scope } from '../../shared/lib/result-functions.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The `filterMap` functions of `effect` that take a `Filter`, a function that returns a `Result`, and keep the successes:
 * every `filterMap` of the installed `effect` but those of `effect/cli` (`Argument`, `Flag`, `Param`), which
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
 * The functions of `effect`'s `Option` module that return an `Option` of their argument, so that passing one as the
 * filter by reference returns an `Option` for each element.
 */
const OPTION_FUNCTIONS: readonly string[] = ['Option.asVoid', 'Option.flatten', 'Option.fromIterable', 'Option.fromNullOr', 'Option.fromNullishOr', 'Option.fromUndefinedOr', 'Option.getFailure', 'Option.getSuccess', 'Option.none', 'Option.some'];

/**
 * The functions of `effect`'s `Option` module that turn a function into one that returns an `Option`.
 */
const OPTION_LIFTS: readonly string[] = ['Option.liftNullishOr', 'Option.liftThrowable'];

/**
 * The values of `effect`'s `Option` module that are an `Option` themselves.
 */
const OPTION_VALUES: readonly string[] = ['Option.Do', 'Option.void'];

/**
 * The functions of `effect`'s `Option` module that produce an `Option` when called, less the dual ones of
 * {@link DATA_FIRST_ARITIES}.
 */
const OPTION_CONSTRUCTORS: readonly string[] = [...OPTION_FUNCTIONS, 'Option.all', 'Option.firstSomeOf', 'Option.gen', 'Option.productMany'];

/**
 * The dual functions of `effect`'s `Option` module that produce an `Option`, with the number of arguments of their
 * data-first form: a call with that many returns an `Option`, a call with fewer is the data-last form, a function that
 * returns one (`Option.map(f)`, `Option.liftPredicate(predicate)`).
 */
const DATA_FIRST_ARITIES: readonly (readonly [string, number])[] = [
  ['Option.andThen', 2],
  ['Option.as', 2],
  ['Option.bind', 3],
  ['Option.bindTo', 2],
  ['Option.filter', 2],
  ['Option.filterMap', 2],
  ['Option.flatMap', 2],
  ['Option.flatMapNullishOr', 2],
  ['Option.let', 3],
  ['Option.liftPredicate', 2],
  ['Option.map', 2],
  ['Option.orElse', 2],
  ['Option.orElseResult', 2],
  ['Option.orElseSome', 2],
  ['Option.product', 2],
  ['Option.tap', 2],
  ['Option.zipLeft', 2],
  ['Option.zipRight', 2],
  ['Option.zipWith', 3],
];

/**
 * The arity of the data-first form of the dual `Option` function a call calls, if it calls one.
 */
const dualArity = (scope: Scope, call: ESTree.CallExpression): Option.Option<number> => {
  return Option.map(
    Array.findFirst(DATA_FIRST_ARITIES, ([name]) => {
      return isReferenceTo(scope.references, call.callee, [name]);
    }),
    ([, arity]) => {
      return arity;
    },
  );
};

/**
 * Whether a call returns an `Option`: a call of an `Option` constructor, or of a dual one in its data-first form.
 */
const callReturnsOption = (scope: Scope, call: ESTree.CallExpression): boolean => {
  return (
    isReferenceTo(scope.references, call.callee, OPTION_CONSTRUCTORS) ||
    Option.exists(dualArity(scope, call), (arity) => {
      return call.arguments.length >= arity;
    })
  );
};

/**
 * Whether a call returns a function that returns an `Option`: a lift into `Option`, or a dual `Option` function in its
 * data-last form.
 */
const callReturnsOptionFunction = (scope: Scope, call: ESTree.CallExpression): boolean => {
  return (
    isReferenceTo(scope.references, call.callee, OPTION_LIFTS) ||
    Option.exists(dualArity(scope, call), (arity) => {
      return call.arguments.length < arity;
    })
  );
};

/**
 * Whether an expression is an `Option`: a call that returns one, or an `Option` value.
 */
const isOptionExpression = (scope: Scope, expression: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(expression)).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return callReturnsOption(scope, call);
    }),
    Match.discriminator('type')('ConditionalExpression', ({ alternate, consequent }) => {
      return isOptionExpression(scope, consequent) || isOptionExpression(scope, alternate);
    }),
    Match.orElse((node) => {
      return isReferenceTo(scope.references, node, OPTION_VALUES);
    }),
  );
};

/**
 * Whether a filter, as the syntax shows it, returns an `Option`: an `Option` function passed by reference, a call that
 * returns a function that returns one, or a function one of whose returns is an `Option`.
 */
const returnsOption = (scope: Scope, filter: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(filter)).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return callReturnsOptionFunction(scope, call);
    }),
    Match.when(isRuntimeFunction, (fn) => {
      return Array.some(returnedExpressions(scope, fn), (expression) => {
        return isOptionExpression(scope, expression);
      });
    }),
    Match.orElse((node) => {
      return isReferenceTo(scope.references, node, OPTION_FUNCTIONS);
    }),
  );
};

/**
 * Reports a filter that returns an `Option` passed to a `filterMap` of `effect` that takes a `Filter`, which returns a
 * `Result`: `Array.filterMap` and the `filterMap` of every other collection, `Effect`, `Stream`, `Channel`, `Option` and
 * `Arbitrary`. At runtime an `Option` is no `Result` and raises no error: most of them keep an element only on a
 * successful `Result`, so they drop every element, and `Channel.filterMap` drops one only on a failed `Result`, so it
 * passes `undefined` on in its place; the type check catches it only where it runs. The filter
 * returns an `Option` when it is an `Option` function passed by reference (`Option.some`, `Option.fromNullishOr`, …), a
 * lift into `Option` (`Option.liftPredicate(predicate)`, `Option.liftNullishOr(f)`, `Option.liftThrowable(f)`), the
 * data-last form of a dual `Option` function (`Option.map(f)`), or a function one of whose returns is a call of an
 * `Option` constructor (`Option.some(x)`, `Option.none()`, `Option.map(option, f)`, …) or an `Option` value; returns of
 * the functions nested in it do not count. A filter wrapped with `Filter.fromPredicateOption` is a `Filter`.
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
