import { Effect, type Result } from 'effect';

/**
 * Lifts pure, fallible domain logic into an Effect, evaluating it lazily on each run.
 * Its `Result` failure lands in the typed failure channel.
 */
export const domain = <Success, Failure>(operation: () => Result.Result<Success, Failure>): Effect.Effect<Success, Failure> => {
  return Effect.suspend(() => {
    return Effect.fromResult(operation());
  });
};
