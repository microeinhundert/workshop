import { Effect, Schema, Stream } from 'effect';

import { StageStateFeed } from '#src/shared/api/stage-state-feed.ts';
import { WireReportedState } from '#src/shared/api/stage-state-wire.ts';
import { RemoteAnswerUnreadable } from '#src/shared/model/remote-control-failures.ts';

/**
 * Reads the state a push carries, as `GetState` answers it.
 */
const decodeState = Schema.decodeUnknownEffect(WireReportedState);

/**
 * The state a push carries, failing with `RemoteAnswerUnreadable` where it is of another shape.
 */
const stateOf = (state: Schema.Json) => {
  return decodeState(state).pipe(
    Effect.mapError((error) => {
      return RemoteAnswerUnreadable.make({
        message: `The stage pushed a state the client cannot read: ${error.message}`,
      });
    }),
  );
};

/**
 * The stage's state each time it changes, over the WebSocket connection of the context. The connection holds one
 * subscription for all its readers: the first reader subscribes (`stage.subscribe`), the last one out unsubscribes
 * (`stage.unsubscribe`), and each reader starts with the latest state. The stage pushes its state at once, then at most
 * ten times a second while it changes, and a reader that falls behind gets the latest; each push reads as `state` does.
 * The stream fails with `RemoteAnswerUnreadable` on a push it cannot read, and with `RemoteControlUnreachable` once the
 * connection closes, whether the stage closed it or its layer was released under the stream: a reader that outlives its
 * connection ends with a failure it can act on (connect again), never in silence. Before the first subscription the
 * stage is asked once for the version of its API, and the stream fails with `StageVersionUnsupported`, subscribing to
 * nothing, where that is another than the client's.
 */
export const stateChanges = Stream.unwrap(
  StageStateFeed.useSync((stageStateFeed) => {
    return stageStateFeed.states.pipe(Stream.mapEffect(stateOf));
  }),
);
