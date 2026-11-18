import { Effect, type Result, Schema } from 'effect';

import { OperationError, type StudioFailure, StudioFailureSchema } from '@/shared/model/errors';

/**
 * Recognizes the first-party failures Studio already classifies.
 */
const isStudioFailure = Schema.is(StudioFailureSchema);

/**
 * Keeps a Studio failure as-is and wraps anything else in an OperationError.
 */
export const failure = (cause: unknown): StudioFailure => {
  if (!isStudioFailure(cause)) {
    return OperationError.make({ cause, message: 'Studio could not complete this operation' });
  }

  return cause;
};

/**
 * Lifts pure, fallible domain logic into an Effect, evaluating it lazily on each run.
 * Its `Result` failure lands in the typed failure channel.
 */
export const domain = <Success, Failure>(operation: () => Result.Result<Success, Failure>): Effect.Effect<Success, Failure> => {
  return Effect.suspend(() => {
    return Effect.fromResult(operation());
  });
};

/**
 * Runs a foreign asynchronous operation, classifying its rejection as a Studio failure.
 * The operation receives an AbortSignal that fires when the fiber is interrupted.
 */
export const io = <Success>(operation: (signal: AbortSignal) => PromiseLike<Success>): Effect.Effect<Success, StudioFailure> => {
  return Effect.tryPromise({ catch: failure, try: operation });
};

/**
 * Builds an operation whose dependencies are resolved on every call, so request-scoped ports such as the signed-in
 * user's repositories come from the calling request's context rather than from the service's construction.
 */
export const perCall = <Dependencies, Requirements, Args extends readonly unknown[], Success, Failure, OperationRequirements>(
  dependencies: Effect.Effect<Dependencies, never, Requirements>,
  build: (resolved: Dependencies) => (...args: Args) => Effect.Effect<Success, Failure, OperationRequirements>,
) => {
  return (...args: Args) => {
    return Effect.flatMap(dependencies, (resolved) => {
      return build(resolved)(...args);
    });
  };
};
