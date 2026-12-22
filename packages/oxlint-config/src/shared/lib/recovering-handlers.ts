import { Array, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { calledDefinition, writtenValue } from './called-definition.ts';
import { holdsNode } from './child-nodes.ts';
import { givesFailure, isConstruction } from './failure-constructions.ts';
import { isNodeOfType, isRuntimeFunction } from './node-types.ts';
import { isReferenceTo, type References } from './references.ts';
import { returnedExpressions } from './result-functions.ts';
import { effectsRunBy, isUnseenEffect } from './run-effects.ts';
import { readsNoParameter } from './unread-parameters.ts';

/**
 * The functions that are a constant function themselves; `Function.constant(value)` makes one.
 */
const CONSTANT_FUNCTIONS = ['Function.constFalse', 'Function.constNull', 'Function.constTrue', 'Function.constUndefined', 'Function.constVoid'];

/**
 * The constructors of an effect that fails, which a handler returns to fail again.
 */
const FAILING_CONSTRUCTORS = ['Effect.die', 'Effect.fail', 'Effect.failCause', 'Effect.failCauseSync', 'Effect.failSync'];

/**
 * How many helpers of the file a returned call is followed through, which ends one that calls itself.
 */
const HELPER_LIMIT = 4;

/**
 * Whether a returned expression may fail again: it holds a failing constructor (`Effect.fail`, `Effect.failSync`,
 * `Effect.failCause`, `Effect.die`, …), builds a failure, calls a function of the file that does, or runs an effect the
 * file does not show ({@link isUnseenEffect}), such as the error itself (`return yield* error`) or what an imported
 * function makes. So `(error) => isMissing(error) ? Effect.succeed(fallback) : Effect.fail(error)` recovers only some
 * reasons.
 */
const mayFailAgain = (references: References, returned: ESTree.Node, helpers = 0): boolean => {
  const { sourceCode } = references;

  const runsUnseen = Array.some(effectsRunBy(references, returned), (effect) => {
    return isUnseenEffect(references, effect);
  });

  if (runsUnseen) {
    return true;
  }

  return holdsNode(writtenValue(sourceCode, returned), sourceCode.visitorKeys, (node) => {
    if (isReferenceTo(references, node, FAILING_CONSTRUCTORS) || (isConstruction(node) && givesFailure(references, node))) {
      return true;
    }

    if (node.type !== 'CallExpression' || helpers >= HELPER_LIMIT) {
      return false;
    }

    return pipe(
      calledDefinition(sourceCode, node),
      Option.exists((definition) => {
        return Array.some(returnedExpressions(sourceCode, definition), (value) => {
          return mayFailAgain(references, value, helpers + 1);
        });
      }),
    );
  });
};

/**
 * The value a call of `Function.constant(value)` gives whatever it is given.
 */
const constantValue = (references: References, handler: ESTree.Node): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(handler, isNodeOfType('CallExpression')),
    Option.filter(({ callee }) => {
      return isReferenceTo(references, callee, ['Function.constant']);
    }),
    Option.flatMap((call) => {
      return Array.head(call.arguments);
    }),
  );
};

/**
 * Whether a handler recovers: nothing it returns can fail again ({@link mayFailAgain}). It is a function or a
 * `Function.constant(…)`, written in place or named in the file. Anything else is not judged: an imported handler or a
 * parameter, which the file does not show, a call that builds the handler and a generator.
 */
export const recovers = (references: References, handler: ESTree.Node): boolean => {
  const { sourceCode } = references;
  const written = writtenValue(sourceCode, handler);
  const constant = constantValue(references, written);

  if (Option.isSome(constant)) {
    return !mayFailAgain(references, constant.value);
  }

  if (!isRuntimeFunction(written) || written.generator) {
    return false;
  }

  return !Array.some(returnedExpressions(sourceCode, written), (returned) => {
    return mayFailAgain(references, returned);
  });
};

/**
 * Whether a handler never looks at the error: a function that reads no parameter, or a constant one
 * (`Function.constFalse`, `Function.constant(…)`).
 */
export const isBlind = (references: References, handler: ESTree.Node): boolean => {
  const written = writtenValue(references.sourceCode, handler);

  if (isRuntimeFunction(written)) {
    return readsNoParameter(references.sourceCode, written);
  }

  return isReferenceTo(references, written, CONSTANT_FUNCTIONS) || Option.isSome(constantValue(references, written));
};

/**
 * Whether a handler recovers ({@link recovers}) without ever looking at the error ({@link isBlind}).
 */
export const recoversBlind = (references: References, handler: ESTree.Node): boolean => {
  if (isReferenceTo(references, writtenValue(references.sourceCode, handler), CONSTANT_FUNCTIONS)) {
    return true;
  }

  return isBlind(references, handler) && recovers(references, handler);
};
