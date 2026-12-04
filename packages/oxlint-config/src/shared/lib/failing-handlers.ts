import { Array, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { pipeCall } from './pipe-calls.ts';
import { isReferenceTo, type References } from './references.ts';
import { returnedExpressions } from './result-functions.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The constructors of an effect that fails: a handler that returns one maps the failure instead of recovering it.
 */
const FAILING_CONSTRUCTORS = ['Effect.die', 'Effect.fail', 'Effect.failCause', 'Effect.failCauseSync', 'Effect.failSync'];

/**
 * The steps that run their argument after the effect they are applied to, so the result is a failure when the argument
 * is one: `Effect.andThen(failure)`, `Effect.flatMap(() => failure)`.
 */
const SEQUENCING_STEPS = ['Effect.andThen', 'Effect.flatMap'];

/**
 * Whether an expression is an effect that fails: a failing constructor (`Effect.fail(…)`), a pipe whose last step
 * sequences one (`….pipe(Effect.andThen(Effect.fail(error)))`), or `Effect.andThen(effect, failure)`; a function
 * argument of a sequencing step fails when every path of it returns one.
 */
const isFailure = (references: References, node: ESTree.Node): boolean => {
  const call = unwrapSyntax(node);

  if (call.type !== 'CallExpression') {
    return false;
  }

  if (isReferenceTo(references, call.callee, FAILING_CONSTRUCTORS)) {
    return true;
  }

  /**
   * Whether the step a sequencing call runs next fails: a failure, or a function whose every return is one.
   */
  const nextFails = (next: ESTree.Node): boolean => {
    if (isFailure(references, next)) {
      return true;
    }

    const returned = returnedExpressions(references.sourceCode, next);

    if (Array.isReadonlyArrayEmpty(returned)) {
      return false;
    }

    return Array.every(returned, (expression) => {
      return isFailure(references, expression);
    });
  };

  if (isReferenceTo(references, call.callee, SEQUENCING_STEPS)) {
    return Option.exists(Array.last(call.arguments), nextFails);
  }

  return Option.exists(pipeCall(references, call), ({ steps }) => {
    return Option.exists(Array.last(steps), (step) => {
      return isFailure(references, step);
    });
  });
};

/**
 * Whether a handler fails on every path it returns from (`Effect.fail(…)`, or a step that ends in one), so it maps the
 * error, or fails again after some work, rather than recovering from it.
 */
export const handlerFails = (references: References, handler: ESTree.Node): boolean => {
  const returned = returnedExpressions(references.sourceCode, handler);

  if (Array.isReadonlyArrayEmpty(returned)) {
    return false;
  }

  return Array.every(returned, (expression) => {
    return isFailure(references, expression);
  });
};

/**
 * The swallowing handlers that take a handler of the error as their last argument, which may fail again instead
 * (Effect 4 has no `Effect.orElse`; `catch` took its place).
 */
const REFAILABLE_HANDLERS = ['Effect.catch'];

/**
 * Whether a call is an `Effect.catch` whose handler fails on every path, so it recovers nothing
 * (#1171).
 */
export const refailsInHandler = (references: References, call: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, call.callee, REFAILABLE_HANDLERS)) {
    return false;
  }

  return Option.exists(Array.last(call.arguments), (handler) => {
    return handlerFails(references, handler);
  });
};
