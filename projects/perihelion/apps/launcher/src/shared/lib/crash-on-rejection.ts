import { Cause, Effect } from 'effect';

/**
 * Waits for a foreign Promise that only a mistake in the Launcher itself rejects: its rejection is a defect.
 */
export const crashOnRejection = <Value>(start: () => Promise<Value>): Effect.Effect<Value> => {
  return Effect.tryPromise({
    catch: Cause.die,
    try: start,
  }).pipe(Effect.catch(Effect.failCause));
};
