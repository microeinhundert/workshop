import { Array, Option, pipe, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { identifierName } from './identifier-name.ts';

/**
 * Whether a function takes exactly one parameter, which may be a rest parameter.
 */
export const takesOneParameter: Predicate.Predicate<ESTree.ArrowFunctionExpression | ESTree.Function> = ({ params }) => {
  return Predicate.isTupleOf(params, 1);
};

/**
 * Whether an arrow function is not `async`.
 */
const isSynchronous: Predicate.Predicate<ESTree.ArrowFunctionExpression> = ({ async }) => {
  return !async;
};

/**
 * Whether an arrow function declares no return type.
 */
const hasNoReturnType: Predicate.Predicate<ESTree.ArrowFunctionExpression> = ({ returnType }) => {
  return Predicate.isNullish(returnType);
};

/**
 * Whether an arrow function declares no return type, or declares `boolean`; a type predicate narrows to a type of its
 * own, which a bare guard in its place would not.
 */
const returnsPlainBoolean: Predicate.Predicate<ESTree.ArrowFunctionExpression> = ({ returnType }) => {
  return Predicate.isNullish(returnType) || returnType.typeAnnotation.type === 'TSBooleanKeyword';
};

/**
 * The parameter an arrow function takes alone, when it is a plain identifier, the function is not `async` and its
 * return type, declared or not, is one `returns` allows.
 */
const soleParameterWith = (arrow: ESTree.ArrowFunctionExpression, returns: Predicate.Predicate<ESTree.ArrowFunctionExpression>): Option.Option<string> => {
  return pipe(
    Array.head(arrow.params),
    Option.filter(() => {
      return pipe(takesOneParameter, Predicate.and(isSynchronous), Predicate.and(returns))(arrow);
    }),
    Option.flatMap(identifierName),
  );
};

/**
 * The parameter an arrow function takes alone, when it is a plain identifier, the function is not `async` and it
 * declares no return type.
 */
export const soleParameter = (arrow: ESTree.ArrowFunctionExpression): Option.Option<string> => {
  return soleParameterWith(arrow, hasNoReturnType);
};

/**
 * The parameter an arrow function takes alone, when it is a plain identifier, the function is not `async` and it
 * declares no return type or `boolean`, never a type predicate.
 */
export const booleanSoleParameter = (arrow: ESTree.ArrowFunctionExpression): Option.Option<string> => {
  return soleParameterWith(arrow, returnsPlainBoolean);
};
