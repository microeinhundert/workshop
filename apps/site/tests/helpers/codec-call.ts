import { Cause, Effect } from 'effect';

/**
 * Runs a purejsimage call that a test makes on its own fixtures. The codec's promise can reject, and a rejection means
 * the fixture is broken rather than the code under test, so the rejection fails the test as a defect.
 */
export const codecCall = <Value>(call: () => PromiseLike<Value>) => {
  return Effect.tryPromise({
    catch: Cause.die,
    try: call,
  }).pipe(Effect.catch(Effect.failCause));
};
