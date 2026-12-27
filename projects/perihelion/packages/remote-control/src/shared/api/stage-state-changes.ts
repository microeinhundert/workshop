import { Effect, Option, Schema, Stream, Struct } from 'effect';

import { StageStateFeed } from '#src/shared/api/stage-state-feed.ts';
import { WireReportedState } from '#src/shared/api/stage-state-wire.ts';
import { pushUnreadable } from '#src/shared/api/state-push.ts';
import type { StageState } from '#src/shared/model/stage-state.ts';

/**
 * A state of the feed, and what the client read of it.
 */
interface StateRead {
  readonly pushed: Schema.JsonObject;
  readonly state: StageState;
}

/**
 * Reads the state the pushes give, as `GetState` answers it.
 */
const decodeState = Schema.decodeUnknownEffect(WireReportedState);

/**
 * Reads a state of the feed, with the screen presets read before where the pushes since left them as they were: 64 of
 * them are most of the state, and too much to read again at every push.
 */
const readAfter = Effect.fnUntraced(function* (before: Option.Option<StateRead>, pushed: Schema.JsonObject) {
  const same = Option.filter(before, (read) => {
    return read.pushed.ScreenPresets === pushed.ScreenPresets;
  });

  if (Option.isNone(same)) {
    return yield* decodeState(pushed);
  }

  const { screenPresets } = same.value.state;

  const rest = yield* decodeState(
    Struct.assign(pushed, {
      ScreenPresets: [],
    }),
  );

  return Struct.assign(rest, {
    screenPresets,
  });
});

/**
 * Reads the next state of the feed and keeps it for the one after, failing with `RemoteAnswerUnreadable` where it is of
 * another shape.
 */
const readNext = Effect.fnUntraced(function* (before: Option.Option<StateRead>, pushed: Schema.JsonObject) {
  const state = yield* Effect.mapError(readAfter(before, pushed), pushUnreadable);

  return [
    Option.some<StateRead>({
      pushed,
      state,
    }),
    [state],
  ] as const satisfies readonly [Option.Option<StateRead>, readonly StageState[]];
});

/**
 * The stage's state each time it changes, over the WebSocket connection of the context. The connection holds one
 * subscription for all its readers: the first reader subscribes (`stage.subscribe`), the last one out unsubscribes
 * (`stage.unsubscribe`), and each reader starts with the latest state. The stage pushes its whole state at once, then
 * what changed at most ten times a second; the client lays the changes over the state it has, so a reader always gets
 * the whole state, read as `state` reads it, and one that falls behind gets the latest.
 * The stream fails with `RemoteAnswerUnreadable` on a push it cannot read, and with `RemoteControlUnreachable` once the
 * connection closes, whether the stage closed it or its layer was released under the stream: a reader that outlives its
 * connection ends with a failure it can act on (connect again), never in silence. Before the first subscription the
 * stage is asked once for the version of its API, and the stream fails with `StageVersionUnsupported`, subscribing to
 * nothing, where that is another than the client's.
 */
export const stateChanges = Stream.unwrap(
  StageStateFeed.useSync((stageStateFeed) => {
    return stageStateFeed.states.pipe(Stream.mapAccumEffect(Option.none<StateRead>, readNext));
  }),
);
