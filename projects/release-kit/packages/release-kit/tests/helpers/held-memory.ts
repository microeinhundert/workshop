import { Effect } from 'effect';

/**
 * The bytes of the buffers the test's thread holds now, those it no longer uses but Node has not collected included.
 */
export const heldBuffers = Effect.sync(() => {
  return process.memoryUsage().arrayBuffers;
});
