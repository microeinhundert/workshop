import { Duration, Effect, Function } from 'effect';

/**
 * Something a consumer cancels to tell its source to stop producing, such as a readable stream or its reader.
 */
interface Cancellable {
  readonly cancel: () => PromiseLike<void>;
}

/**
 * The longest the detached fiber waits for a cancel to settle before it gives the source up.
 */
const CANCEL_WAIT = Duration.seconds(10);

/**
 * Starts cancelling `source` on a detached fiber and returns without waiting for the cancel to settle, so a source
 * whose cancel never settles cannot hold the fiber that gave it up (a request's codec permit, for one). A cancel that
 * rejects, as one of a stream that is locked or already closed does, is ignored, and one that has not settled after
 * {@link CANCEL_WAIT} is given up, so no detached fiber outlives it.
 */
export const cancelStream = (source: Cancellable) => {
  return Effect.tryPromise({
    catch: Function.constVoid,
    try: () => {
      return source.cancel();
    },
  }).pipe(
    Effect.timeoutOption(CANCEL_WAIT),
    Effect.ignore,
    Effect.forkDetach({
      startImmediately: true,
    }),
    Effect.asVoid,
  );
};
