import { Array, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, type References } from '../references.ts';
import { unwrapSyntax } from '../typed-wrappers.ts';

/**
 * The functions of `effect`'s `Option` module that return an `Option` of their argument, so that passing one by
 * reference returns an `Option` for each element.
 */
export const OPTION_FUNCTIONS: readonly string[] = ['Option.asVoid', 'Option.flatten', 'Option.fromIterable', 'Option.fromNullOr', 'Option.fromNullishOr', 'Option.fromUndefinedOr', 'Option.getFailure', 'Option.getSuccess', 'Option.none', 'Option.some'];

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
const dualArity = (references: References, call: ESTree.CallExpression): Option.Option<number> => {
  return Option.map(
    Array.findFirst(DATA_FIRST_ARITIES, ([name]) => {
      return isReferenceTo(references, call.callee, [name]);
    }),
    ([, arity]) => {
      return arity;
    },
  );
};

/**
 * Whether a call returns an `Option`: a call of an `Option` constructor, or of a dual one in its data-first form.
 */
const callReturnsOption = (references: References, call: ESTree.CallExpression): boolean => {
  return (
    isReferenceTo(references, call.callee, OPTION_CONSTRUCTORS) ||
    Option.exists(dualArity(references, call), (arity) => {
      return call.arguments.length >= arity;
    })
  );
};

/**
 * Whether a call returns a function that returns an `Option`: a lift into `Option`, or a dual `Option` function in its
 * data-last form.
 */
export const callReturnsOptionFunction = (references: References, call: ESTree.CallExpression): boolean => {
  return (
    isReferenceTo(references, call.callee, OPTION_LIFTS) ||
    Option.exists(dualArity(references, call), (arity) => {
      return call.arguments.length < arity;
    })
  );
};

/**
 * Whether an expression is an `Option`: a call of `effect`'s `Option` module that returns one, or an `Option` value.
 */
export const isOptionExpression = (references: References, expression: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(expression)).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return callReturnsOption(references, call);
    }),
    Match.discriminator('type')('ConditionalExpression', ({ alternate, consequent }) => {
      return isOptionExpression(references, consequent) || isOptionExpression(references, alternate);
    }),
    Match.orElse((node) => {
      return isReferenceTo(references, node, OPTION_VALUES);
    }),
  );
};
