import { Data, Effect } from 'effect';
import type { Handle } from 'remix/component';

type FrameReloadOptions = Parameters<Handle['frame']['reload']>[0];

export class ViewRequestError extends Data.TaggedError('ViewRequestError')<{
  readonly cause?: unknown;
  readonly message: string;
}> {}

/** Remix and the DOM are foreign runtime boundaries; application work stays in Effects. */
export const refreshFrame = (frame: Handle['frame'], options?: FrameReloadOptions) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return new ViewRequestError({ cause, message: 'Could not update Studio. Check your connection and try again.' });
    },
    try: async () => {
      return await frame.reload(options);
    },
  });
};

/** Re-renders a component after its state changed. */
export const updateView = (handle: Pick<Handle, 'update'>) => {
  return Effect.promise(async () => {
    return await handle.update();
  });
};

/** Remix disposes the component and its polling fiber together. */
export const startPolling = (handle: Pick<Handle, 'signal'>, program: Effect.Effect<void>) => {
  return Effect.runFork(program, { signal: handle.signal });
};
