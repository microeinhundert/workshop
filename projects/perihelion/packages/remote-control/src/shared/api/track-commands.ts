// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Effect } from 'effect';

import { EmptyCommand } from '#src/shared/api/empty-command.ts';
import { functionSpan } from '#src/shared/api/sentry-operations.ts';
import { commandEncoder, sendCommand, type StageConnection } from '#src/shared/api/stage-calls.ts';
import { withOutcome } from '#src/shared/api/stage-spans.ts';
import { WireTrackLoad } from '#src/shared/api/track-wire.ts';
import type { TrackLoad } from '#src/shared/model/track-load.ts';

/**
 * Writes a `LoadTrack` command as the stage actor takes it.
 */
const encodeTrackLoad = commandEncoder(WireTrackLoad);

/**
 * Writes an `UnloadTrack` command as the stage actor takes it.
 */
const encodeTrackUnload = commandEncoder(EmptyCommand);

/**
 * Has the stage fetch a Track by its ID and play the Show to it once it is there (`LoadTrack`). It is
 * sent once the stage has taken the command: the state tells when the Track is loaded, or why it failed.
 */
const loadTrackOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.loadTrack', functionSpan('LoadTrack'))(function* (command: TrackLoad) {
    yield* sendCommand(stageConnection, 'LoadTrack', encodeTrackLoad(command));
  }, withOutcome);
};

/**
 * Has the stage play its built-in Show without a Track again (`UnloadTrack`).
 */
const unloadTrack = Effect.fn('StageRemote.unloadTrack', functionSpan('UnloadTrack'))(function* (stageConnection: StageConnection) {
  yield* sendCommand(stageConnection, 'UnloadTrack', encodeTrackUnload({}));
}, withOutcome);

/**
 * What a client has the stage do with a Track: load one, and go back to the built-in Show.
 */
export const trackCommands = (stageConnection: StageConnection) => {
  return {
    loadTrack: loadTrackOn(stageConnection),
    unloadTrack: unloadTrack(stageConnection),
  };
};
