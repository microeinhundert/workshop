import { Effect, Schema } from 'effect';

import { WirePixelLines } from '#src/shared/api/pixel-lines-wire.ts';
import { WireFixtures, WireLasers, WireTrusses } from '#src/shared/api/programmer-wire.ts';
import { WireShow } from '#src/shared/api/show-wire.ts';
import { readAnswer, sendCommand, type StageConnection } from '#src/shared/api/stage-calls.ts';
import { WireColourPresetRemoval, WireColourPresets, WireNextAct, WireRelease, WireStageAnswer } from '#src/shared/api/stage-wire.ts';
import { WireStrobes } from '#src/shared/api/strobes-wire.ts';
import type { ColourPresetRemoval, ColourPresetsCommand } from '#src/shared/model/colour-preset.ts';
import type { FixturesCommand } from '#src/shared/model/fixtures-command.ts';
import type { LasersCommand } from '#src/shared/model/lasers-command.ts';
import type { PixelLinesCommand } from '#src/shared/model/pixel-lines-command.ts';
import type { ReleaseCommand } from '#src/shared/model/programmer-channel.ts';
import type { ShowParameters } from '#src/shared/model/show-parameters.ts';
import type { StageFunction } from '#src/shared/model/stage-object.ts';
import type { StrobesCommand } from '#src/shared/model/strobes-command.ts';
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
 * Writes a `SetStrobes` command as the stage actor takes it.
 */
const encodeStrobes = Schema.encodeEffect(WireStrobes);

/**
 * Writes a `SetPixelLines` command as the stage actor takes it.
 */
const encodePixelLines = Schema.encodeEffect(WirePixelLines);

/**
 * Writes a `SetColorPresets` command as the stage actor takes it.
 */
const encodeColourPresets = Schema.encodeEffect(WireColourPresets);

/**
 * Writes a `RemoveColorPresets` command as the stage actor takes it.
 */
const encodeColourPresetRemoval = Schema.encodeEffect(WireColourPresetRemoval);

/**
 * The answer of a command that programs lights which can flash the room.
 */
const decodeAnswer = Schema.decodeUnknownEffect(
  Schema.Struct({
    ReturnValue: WireStageAnswer,
  }),
);

/**
 * Sends a command that programs lights which can flash the room and gives what the stage answers: whether its limit on
 * flicker leaves out a flash of them.
 */
export const programLights = Effect.fnUntraced(function* (stageConnection: StageConnection, functionName: StageFunction, encoding: Effect.Effect<Schema.Json, Schema.SchemaError>) {
  const body = yield* sendCommand(stageConnection, functionName, encoding);
  const answer = yield* readAnswer(functionName, decodeAnswer, body);

  return answer.ReturnValue;
});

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
 * Programs the show's state beside the Rig (`SetShow`), and gives whether the stage plays it as asked.
 */
export const setShowOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setShow')(function* (parameters: ShowParameters) {
    return yield* programLights(stageConnection, 'SetShow', encodeShow(parameters));
  });
};

/**
 * Programs the Fixtures it names (`SetFixtures`), and gives whether the stage plays them as asked.
 */
export const setFixturesOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setFixtures')(function* (command: FixturesCommand) {
    return yield* programLights(stageConnection, 'SetFixtures', encodeFixtures(command));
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

/**
 * Programs the strobes of the field under the roof it names (`SetStrobes`), and gives whether the stage plays them as
 * asked.
 */
export const setStrobesOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setStrobes')(function* (command: StrobesCommand) {
    return yield* programLights(stageConnection, 'SetStrobes', encodeStrobes(command));
  });
};

/**
 * Programs the stretches of the pixel lines under the roof it names (`SetPixelLines`), and gives whether the stage
 * plays them as asked.
 */
export const setPixelLinesOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setPixelLines')(function* (command: PixelLinesCommand) {
    return yield* programLights(stageConnection, 'SetPixelLines', encodePixelLines(command));
  });
};

/**
 * Stores colours under names, which every colour of a command may follow (`SetColorPresets`), and gives whether the
 * stage plays what follows them as asked.
 */
export const setColourPresetsOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setColourPresets')(function* (command: ColourPresetsCommand) {
    return yield* programLights(stageConnection, 'SetColorPresets', encodeColourPresets(command));
  });
};

/**
 * Removes stored colours by their names; what followed one keeps the colour it had (`RemoveColorPresets`).
 */
export const removeColourPresetsOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.removeColourPresets')(function* (command: ColourPresetRemoval) {
    yield* sendCommand(stageConnection, 'RemoveColorPresets', encodeColourPresetRemoval(command));
  });
};
