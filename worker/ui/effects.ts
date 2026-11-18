import { Data, Effect } from 'effect';
import type { Handle } from 'remix/component';
export class ViewRequestError extends Data.TaggedError('ViewRequestError')<{
  readonly message: string;
  readonly cause?: unknown;
}> {}
/** Remix and the DOM are foreign runtime boundaries; application work stays in Effects. */
export const refreshFrame = (
  frame: Handle['frame'],
  options?: Parameters<Handle['frame']['reload']>[0],
) =>
  Effect.tryPromise({
    try: () => frame.reload(options),
    catch: (cause) =>
      new ViewRequestError({
        message: 'Could not update Studio. Check your connection and try again.',
        cause,
      }),
  });
export const updateView = (handle: Pick<Handle, 'update'>) =>
  Effect.promise(() => handle.update());
/** Remix disposes the component and its polling fiber together. */
export function startPolling(
  handle: Pick<Handle, 'signal'>,
  program: Effect.Effect<void>,
) {
  return Effect.runFork(program, { signal: handle.signal });
}
