import { Effect, Schema } from 'effect';
import type { Handle } from 'remix/component';

import { FAILURE_FIELDS } from '@/shared/model/domain-errors';

/**
 * Options Remix accepts when reloading a frame.
 */
type FrameReloadOptions = Parameters<Handle['frame']['reload']>[0];

/**
 * A browser request behind a view update failed, usually because the network is unavailable.
 */
export class ViewRequestError extends Schema.TaggedError<ViewRequestError, { readonly brand: unique symbol }>()('ViewRequestError', FAILURE_FIELDS) {}

/**
 * Reloads a Remix frame, turning a failed request into a ViewRequestError with a message fit for the user.
 * Remix and the DOM are foreign runtime boundaries; application work stays in Effects.
 */
export const refreshFrame = (frame: Handle['frame'], options?: FrameReloadOptions) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return ViewRequestError.make({ cause, message: 'Could not update Studio. Check your connection and try again.' });
    },
    try: async () => {
      return await frame.reload(options);
    },
  });
};

/**
 * Re-renders a component after its state changed.
 */
export const updateView = (handle: Pick<Handle, 'update'>) => {
  return Effect.promise(async () => {
    return await handle.update();
  });
};

/**
 * Starts a polling program in the background, tied to the component's lifetime.
 * The component's abort signal interrupts the fiber, so Remix disposes the component and its polling together.
 */
export const startPolling = (handle: Pick<Handle, 'signal'>, program: Effect.Effect<void>) => {
  return Effect.runFork(program, { signal: handle.signal });
};
