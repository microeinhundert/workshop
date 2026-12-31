// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Effect } from 'effect';

import { EmptyCommand } from '#src/shared/api/empty-command.ts';
import { functionSpan } from '#src/shared/api/sentry-operations.ts';
import { WireShowStart } from '#src/shared/api/show-start-wire.ts';
import { commandEncoder, sendCommand, type StageConnection } from '#src/shared/api/stage-calls.ts';
import { withOutcome } from '#src/shared/api/stage-spans.ts';
import type { ShowStart } from '#src/shared/model/show-start.ts';

/**
 * Writes a `StartShow` command as the stage actor takes it.
 */
const encodeShowStart = commandEncoder(WireShowStart);

/**
 * Writes a `SkipOpening` command as the stage actor takes it.
 */
const encodeSkipOpening = commandEncoder(EmptyCommand);

/**
 * Starts the Show from its beginning, with the Opening before it or without (`StartShow`).
 */
export const startShowOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.startShow', functionSpan('StartShow'))(function* (command: ShowStart) {
    yield* sendCommand(stageConnection, 'StartShow', encodeShowStart(command));
  }, withOutcome);
};

/**
 * Ends the Opening that plays, so the Show's first beat comes within a second (`SkipOpening`).
 */
export const skipOpening = Effect.fn('StageRemote.skipOpening', functionSpan('SkipOpening'))(function* (stageConnection: StageConnection) {
  yield* sendCommand(stageConnection, 'SkipOpening', encodeSkipOpening({}));
}, withOutcome);
