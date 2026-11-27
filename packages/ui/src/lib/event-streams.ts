import { Effect, Stream } from 'effect';

/**
 * A stream that listens for each `type` event of `target` while it is read and runs `step` inside the listener, during
 * the event's dispatch, so a step that cancels the event (`preventDefault`) does so before the browser or a router acts
 * on it; it gives nothing, and the listener goes when the stream ends.
 */
export const onEach = <Event>(target: Stream.EventListener<Event>, type: string, step: (event: Event) => void) => {
  return Stream.callback<never>(() => {
    return Effect.acquireRelease(
      Effect.sync(() => {
        target.addEventListener(type, step);
      }),
      () => {
        return Effect.sync(() => {
          target.removeEventListener(type, step);
        });
      },
    );
  });
};
