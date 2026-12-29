import { Array, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { writtenValue } from '../called-definition.ts';
import { isNodeOfType, isRuntimeFunction } from '../node-types.ts';
import { isReferenceTo, type References } from '../references.ts';
import { readsNoParameter } from '../unread-parameters.ts';

/**
 * The functions that are a constant function themselves; `Function.constant(value)` makes one.
 */
const CONSTANT_FUNCTIONS = ['Function.constFalse', 'Function.constNull', 'Function.constTrue', 'Function.constUndefined', 'Function.constVoid'];

/**
 * Whether an expression is, or names, a constant function of `effect` that is no call (`Function.constFalse`).
 */
export const isConstantFunction = (references: References, expression: ESTree.Node): boolean => {
  return isReferenceTo(references, writtenValue(references.sourceCode, expression), CONSTANT_FUNCTIONS);
};

/**
 * The value a call of `Function.constant(value)` gives whatever it is given.
 */
export const constantValue = (references: References, expression: ESTree.Node): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(expression, isNodeOfType('CallExpression')),
    Option.filter(({ callee }) => {
      return isReferenceTo(references, callee, ['Function.constant']);
    }),
    Option.flatMap((call) => {
      return Array.head(call.arguments);
    }),
  );
};

/**
 * Whether a function never looks at what it is given: a function that reads no
 * parameter, or a constant one (`Function.constFalse`, `Function.constant(…)`).
 */
export const isBlind = (references: References, expression: ESTree.Node): boolean => {
  const written = writtenValue(references.sourceCode, expression);

  if (isRuntimeFunction(written)) {
    return readsNoParameter(references.sourceCode, written);
  }

  return isConstantFunction(references, written) || Option.isSome(constantValue(references, written));
};
