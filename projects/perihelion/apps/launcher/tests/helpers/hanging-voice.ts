import { Effect } from 'effect';

/**
 * The channel between the threads of a test, on which a voice says that it hangs now.
 */
const CHANNEL = 'a voice that hangs';

/**
 * Says so, and holds the thread up for ever: as the model does, it does
 * not look up from its work, so that only an end by force ends it.
 */
export const hang = Effect.sync(() => {
  const channel = new BroadcastChannel(CHANNEL);

  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a channel takes no origin, as a window does
  channel.postMessage('now');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT)), 0, 0);
});

/**
 * Waits until a voice hangs.
 */
export const untilHanging = Effect.callback<void>((resume) => {
  const channel = new BroadcastChannel(CHANNEL);

  channel.addEventListener('message', () => {
    channel.close();
    resume(Effect.void);
  });

  return Effect.sync(() => {
    channel.close();
  });
});
