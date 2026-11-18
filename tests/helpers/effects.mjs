import { Effect, Result } from 'effect';
/** Test boundary: retain the typed failure for node:assert.rejects. */
export async function run(effect) {
  return value(await Effect.runPromise(Effect.result(effect)));
}
export function value(result) {
  if (Result.isFailure(result)) throw result.failure;
  return result.success;
}
