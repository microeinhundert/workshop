import { Array, Function, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from '../const-initializers.ts';
import { isFunctionLike, isNodeOfType } from '../node-types.ts';
import { propertyValue } from '../property-value.ts';
import { isReferenceTo, type References } from '../references.ts';
import { resolveVariable } from '../scope.ts';
import { unwrapSyntax } from '../typed-wrappers.ts';
import { readsNoParameter } from '../unread-parameters.ts';
import { previousStep } from './pipe-calls.ts';

/**
 * The function that catches what a call throws, as a `Result`.
 */
const TRY = ['Result.try'];

/**
 * Whether an expression is the `Result` of a `Result.try`: a call of it, the function itself as a pipe step, or a
 * `const` of a call.
 */
const isTryResult = (references: References, expression: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(expression)).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return isReferenceTo(references, callee, TRY);
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return pipe(
        resolveVariable(references.sourceCode, identifier),
        Option.flatMap(stableConstInitializer),
        Option.exists((initializer) => {
          return isTryResult(references, initializer);
        }),
      );
    }),
    Match.orElse((node) => {
      return isReferenceTo(references, node, TRY);
    }),
  );
};

/**
 * The value a call of a dual function works on: its first argument when it has the handlers after it, else what a pipe
 * runs before it.
 */
const subjectOf = (references: References, call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  if (Option.isSome(Array.get(call.arguments, 1))) {
    return Array.head(call.arguments);
  }

  return previousStep(references, call);
};

/**
 * Whether a handler takes nothing of what it is given: a function that reads no parameter, or `Function.constant(…)`.
 */
const takesNothing = (references: References, handler: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(handler)).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return isReferenceTo(references, callee, ['Function.constant']);
    }),
    Match.when(isFunctionLike, (fn) => {
      return readsNoParameter(references.sourceCode, fn);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The `onFailure` handler of a `Result.match` over a `Result.try` that drops what was thrown: it reads no parameter.
 */
export const droppedThrow = (references: References, call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  if (!isReferenceTo(references, call.callee, ['Result.match'])) {
    return Option.none();
  }

  const isOverTry = Option.exists(subjectOf(references, call), (subject) => {
    return isTryResult(references, subject);
  });

  return pipe(
    Array.last(call.arguments),
    Option.filter(isNodeOfType('ObjectExpression')),
    Option.flatMap((handlers) => {
      return propertyValue(handlers, 'onFailure');
    }),
    Option.filter((handler) => {
      return isOverTry && takesNothing(references, handler);
    }),
  );
};
