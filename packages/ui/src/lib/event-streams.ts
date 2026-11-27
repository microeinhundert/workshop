import { Effect, Function, Option, Queue, Stream } from 'effect';

/**
 * A stream that listens for each `type` event of `target` while it is read and runs `step` inside the listener, during
 * the event's dispatch, giving what `step` reports for it; the listener goes when the stream ends. State `step` keeps
 * is current by the time the next listener of the page runs, which a stream mapped over `Stream.fromEventListener`
 * only updates once its fiber reads the event.
 */
export const reportEach = <Event, Report>(target: Stream.EventListener<Event>, type: string, step: (event: Event) => Option.Option<Report>) => {
  return Stream.callback<Report>((queue) => {
    /**
     * Steps for the event and offers its report, if any, to the stream.
     */
    const listener = (event: Event) => {
      Option.match(step(event), {
        onNone: Function.constVoid,
        onSome: (report) => {
          Queue.offerUnsafe(queue, report);
        },
      });
    };

    return Effect.acquireRelease(
      Effect.sync(() => {
        target.addEventListener(type, listener);
      }),
      () => {
        return Effect.sync(() => {
          target.removeEventListener(type, listener);
        });
      },
    );
  });
};

/**
 * A stream that listens for each `type` event of `target` while it is read and runs `step` inside the listener, during
 * the event's dispatch, so a step that cancels the event (`preventDefault`) does so before the browser or a router acts
 * on it; it gives nothing, and the listener goes when the stream ends.
 */
export const onEach = <Event>(target: Stream.EventListener<Event>, type: string, step: (event: Event) => void) => {
  return reportEach(target, type, (event: Event) => {
    step(event);

    return Option.none();
  });
};
