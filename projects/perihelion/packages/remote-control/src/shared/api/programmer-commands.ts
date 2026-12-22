import { Effect, Schema } from 'effect';

import { WireFixtures, WireLasers, WireTrusses } from '#src/shared/api/programmer-wire.ts';
import { WireShow } from '#src/shared/api/show-wire.ts';
import { sendCommand, type StageConnection } from '#src/shared/api/stage-calls.ts';
import { WireNextAct, WireRelease } from '#src/shared/api/stage-wire.ts';
import type { FixturesCommand } from '#src/shared/model/fixtures-command.ts';
import type { LasersCommand } from '#src/shared/model/lasers-command.ts';
import type { ReleaseCommand } from '#src/shared/model/programmer-channel.ts';
import type { ShowParameters } from '#src/shared/model/show-parameters.ts';
import type { TrussesCommand } from '#src/shared/model/trusses-command.ts';

/**
 * Writes a `Release` command as the stage actor takes it.
 */
const encodeRelease = Schema.encodeEffect(WireRelease);

/**
 * Writes a `NextAct` command as the stage actor takes it.
 */
const encodeNextAct = Schema.encodeEffect(WireNextAct);

/**
 * Writes a `SetShow` command as the stage actor takes it.
 */
const encodeShow = Schema.encodeEffect(WireShow);

/**
 * Writes a `SetFixtures` command as the stage actor takes it.
 */
const encodeFixtures = Schema.encodeEffect(WireFixtures);

/**
 * Writes a `SetTrusses` command as the stage actor takes it.
 */
const encodeTrusses = Schema.encodeEffect(WireTrusses);

/**
 * Writes a `SetLasers` command as the stage actor takes it.
 */
const encodeLasers = Schema.encodeEffect(WireLasers);

/**
 * Releases the channels it lists, or every channel, so playback plays them again (`Release`).
 */
export const releaseOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.release')(function* (command: ReleaseCommand) {
    yield* sendCommand(stageConnection, 'Release', encodeRelease(command));
  });
};

/**
 * Jumps the transport to the start of the next Act, from the last back to the first (`NextAct`).
 */
export const nextAct = Effect.fn('StageRemote.nextAct')(function* (stageConnection: StageConnection) {
  yield* sendCommand(stageConnection, 'NextAct', encodeNextAct({}));
});

/**
 * Programs the show's state beside the Rig (`SetShow`).
 */
export const setShowOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setShow')(function* (parameters: ShowParameters) {
    yield* sendCommand(stageConnection, 'SetShow', encodeShow(parameters));
  });
};

/**
 * Programs the Fixtures it names (`SetFixtures`).
 */
export const setFixturesOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setFixtures')(function* (command: FixturesCommand) {
    yield* sendCommand(stageConnection, 'SetFixtures', encodeFixtures(command));
  });
};

/**
 * Programs the Rails and Flown battens it names (`SetTrusses`).
 */
export const setTrussesOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setTrusses')(function* (command: TrussesCommand) {
    yield* sendCommand(stageConnection, 'SetTrusses', encodeTrusses(command));
  });
};

/**
 * Programs the laser projectors it names (`SetLasers`).
 */
export const setLasersOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setLasers')(function* (command: LasersCommand) {
    yield* sendCommand(stageConnection, 'SetLasers', encodeLasers(command));
  });
};
