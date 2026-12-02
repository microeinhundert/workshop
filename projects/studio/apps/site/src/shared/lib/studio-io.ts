import { Effect, Schema } from 'effect';

import { OperationError, type StudioFailure, StudioFailureSchema } from '#src/shared/model/studio-failures.ts';

/**
 * Recognizes the first-party failures Studio already classifies.
 */
const isStudioFailure = Schema.is(StudioFailureSchema);

/**
 * Keeps a Studio failure as-is and wraps anything else in an OperationError.
 */
export const failure = (cause: unknown): StudioFailure => {
  if (!isStudioFailure(cause)) {
    return OperationError.make({
      cause,
      message: 'Studio could not complete this operation',
    });
  }

  return cause;
};

/**
 * Runs a foreign asynchronous operation, classifying its rejection as a Studio failure.
 * The operation receives an AbortSignal that fires when the fiber is interrupted.
 */
export const io = <Success>(operation: (signal: AbortSignal) => PromiseLike<Success>): Effect.Effect<Success, StudioFailure> => {
  return Effect.tryPromise({
    catch: failure,
    try: operation,
  });
};
