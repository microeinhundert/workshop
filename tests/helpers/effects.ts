import { Effect, Result } from 'effect';

/** Unwraps a Result, rethrowing its typed failure so `rejects` assertions can inspect it. */
export function value<A, E>(result: Result.Result<A, E>): A {
  if (Result.isFailure(result)) {
    throw result.failure;
  }
  return result.success;
}

/** Runs an Effect at the test boundary, retaining the typed failure as the rejection. */
export async function run<A, E>(effect: Effect.Effect<A, E>): Promise<A> {
  return value(await Effect.runPromise(Effect.result(effect)));
}
