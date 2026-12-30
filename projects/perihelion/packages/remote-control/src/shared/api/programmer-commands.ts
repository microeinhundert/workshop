import { Effect, Schema } from 'effect';

import { WireStageAnswer } from '#src/shared/api/flashes-wire.ts';
import { WireLasers } from '#src/shared/api/lasers-wire.ts';
import { WirePixelLines } from '#src/shared/api/pixel-lines-wire.ts';
import { WireFixtures } from '#src/shared/api/programmer-wire.ts';
import { WireRelease } from '#src/shared/api/release-wire.ts';
import { functionSpan } from '#src/shared/api/sentry-operations.ts';
import { WireShow } from '#src/shared/api/show-wire.ts';
import { commandEncoder, readAnswer, sendCommand, type StageConnection } from '#src/shared/api/stage-calls.ts';
import { withOutcome } from '#src/shared/api/stage-spans.ts';
import { WireColourPresetRemoval, WireColourPresets } from '#src/shared/api/stage-wire.ts';
import { WireStrobes } from '#src/shared/api/strobes-wire.ts';
import { WireNextAct } from '#src/shared/api/transport-wire.ts';
import { WireTrusses } from '#src/shared/api/trusses-wire.ts';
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
const encodeRelease = commandEncoder(WireRelease);

/**
 * Writes a `NextAct` command as the stage actor takes it.
 */
const encodeNextAct = commandEncoder(WireNextAct);

/**
 * Writes a `SetShow` command as the stage actor takes it.
 */
const encodeShow = commandEncoder(WireShow);

/**
 * Writes a `SetFixtures` command as the stage actor takes it.
 */
const encodeFixtures = commandEncoder(WireFixtures);

/**
 * Writes a `SetTrusses` command as the stage actor takes it.
 */
const encodeTrusses = commandEncoder(WireTrusses);

/**
 * Writes a `SetLasers` command as the stage actor takes it.
 */
const encodeLasers = commandEncoder(WireLasers);

/**
 * Writes a `SetStrobes` command as the stage actor takes it.
 */
const encodeStrobes = commandEncoder(WireStrobes);

/**
 * Writes a `SetPixelLines` command as the stage actor takes it.
 */
const encodePixelLines = commandEncoder(WirePixelLines);

/**
 * Writes a `SetColorPresets` command as the stage actor takes it.
 */
const encodeColourPresets = commandEncoder(WireColourPresets);

/**
 * Writes a `RemoveColorPresets` command as the stage actor takes it.
 */
const encodeColourPresetRemoval = commandEncoder(WireColourPresetRemoval);

/**
 * The answer of a command that programs lights which can flash the room.
 */
const decodeAnswer = Schema.decodeUnknownEffect(
  Schema.Struct({
    ReturnValue: WireStageAnswer,
  }),
);

/**
 * Sends a command that programs lights which can flash the room and gives what
 * the stage answers: whether its limit on flicker leaves out a flash of them.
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
  return Effect.fn('StageRemote.release', functionSpan('Release'))(function* (command: ReleaseCommand) {
    yield* sendCommand(stageConnection, 'Release', encodeRelease(command));
  }, withOutcome);
};

/**
 * Jumps the transport to the start of the next Act, from the last back to the first (`NextAct`).
 */
export const nextAct = Effect.fn('StageRemote.nextAct', functionSpan('NextAct'))(function* (stageConnection: StageConnection) {
  yield* sendCommand(stageConnection, 'NextAct', encodeNextAct({}));
}, withOutcome);

/**
 * Programs the show's state beside the Rig (`SetShow`), and gives whether the stage plays it as asked.
 */
export const setShowOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setShow', functionSpan('SetShow'))(function* (parameters: ShowParameters) {
    return yield* programLights(stageConnection, 'SetShow', encodeShow(parameters));
  }, withOutcome);
};

/**
 * Programs the Fixtures it names (`SetFixtures`), and gives whether the stage plays them as asked.
 */
export const setFixturesOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setFixtures', functionSpan('SetFixtures'))(function* (command: FixturesCommand) {
    return yield* programLights(stageConnection, 'SetFixtures', encodeFixtures(command));
  }, withOutcome);
};

/**
 * Programs the Rails and Flown battens it names (`SetTrusses`).
 */
export const setTrussesOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setTrusses', functionSpan('SetTrusses'))(function* (command: TrussesCommand) {
    yield* sendCommand(stageConnection, 'SetTrusses', encodeTrusses(command));
  }, withOutcome);
};

/**
 * Programs the laser projectors it names (`SetLasers`).
 */
export const setLasersOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setLasers', functionSpan('SetLasers'))(function* (command: LasersCommand) {
    yield* sendCommand(stageConnection, 'SetLasers', encodeLasers(command));
  }, withOutcome);
};

/**
 * Programs the strobes of the field under the roof it names
 * (`SetStrobes`), and gives whether the stage plays them as asked.
 */
export const setStrobesOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setStrobes', functionSpan('SetStrobes'))(function* (command: StrobesCommand) {
    return yield* programLights(stageConnection, 'SetStrobes', encodeStrobes(command));
  }, withOutcome);
};

/**
 * Programs the stretches of the pixel lines under the roof it names
 * (`SetPixelLines`), and gives whether the stage plays them as asked.
 */
export const setPixelLinesOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setPixelLines', functionSpan('SetPixelLines'))(function* (command: PixelLinesCommand) {
    return yield* programLights(stageConnection, 'SetPixelLines', encodePixelLines(command));
  }, withOutcome);
};

/**
 * Stores colours under names, which every colour of a command may follow
 * (`SetColorPresets`), and gives whether the stage plays what follows them as asked.
 */
export const setColourPresetsOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setColourPresets', functionSpan('SetColorPresets'))(function* (command: ColourPresetsCommand) {
    return yield* programLights(stageConnection, 'SetColorPresets', encodeColourPresets(command));
  }, withOutcome);
};

/**
 * Removes stored colours by their names; what followed one keeps the colour it had (`RemoveColorPresets`).
 */
export const removeColourPresetsOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.removeColourPresets', functionSpan('RemoveColorPresets'))(function* (command: ColourPresetRemoval) {
    yield* sendCommand(stageConnection, 'RemoveColorPresets', encodeColourPresetRemoval(command));
  }, withOutcome);
};
