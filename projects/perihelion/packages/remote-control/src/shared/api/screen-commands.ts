import { Effect } from 'effect';

import { programLights } from '#src/shared/api/programmer-commands.ts';
import { WireScreenDrawingRemoval, WireScreenDrawings } from '#src/shared/api/screen-drawings-wire.ts';
import { WireScreenPresetRemoval, WireScreenPresets, WireScreens } from '#src/shared/api/screens-wire.ts';
import { commandEncoder, sendCommand, type StageConnection } from '#src/shared/api/stage-calls.ts';
import type { ScreenDrawingRemoval, ScreenDrawingsCommand } from '#src/shared/model/screen-drawing.ts';
import type { ScreenPresetRemoval, ScreenPresetsCommand } from '#src/shared/model/screen-preset.ts';
import type { ScreensCommand } from '#src/shared/model/screens-command.ts';

/**
 * Writes a `SetScreens` command as the stage actor takes it.
 */
const encodeScreens = commandEncoder(WireScreens);

/**
 * Writes a `SetScreenPresets` command as the stage actor takes it.
 */
const encodeScreenPresets = commandEncoder(WireScreenPresets);

/**
 * Writes a `RemoveScreenPresets` command as the stage actor takes it.
 */
const encodeScreenPresetRemoval = commandEncoder(WireScreenPresetRemoval);

/**
 * Writes a `SetScreenDrawings` command as the stage actor takes it.
 */
const encodeScreenDrawings = commandEncoder(WireScreenDrawings);

/**
 * Writes a `RemoveScreenDrawings` command as the stage actor takes it.
 */
const encodeScreenDrawingRemoval = commandEncoder(WireScreenDrawingRemoval);

/**
 * Shows pictures on the LED panels it names (`SetScreens`), and gives whether the stage plays them as asked.
 */
export const setScreensOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setScreens')(function* (command: ScreensCommand) {
    return yield* programLights(stageConnection, 'SetScreens', encodeScreens(command));
  });
};

/**
 * Stores pictures for the screens under names, which every use of the screens may show (`SetScreenPresets`), and gives
 * whether the stage plays what shows them as asked.
 */
export const setScreenPresetsOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setScreenPresets')(function* (command: ScreenPresetsCommand) {
    return yield* programLights(stageConnection, 'SetScreenPresets', encodeScreenPresets(command));
  });
};

/**
 * Removes stored pictures by their names; what showed one keeps the layers it had (`RemoveScreenPresets`).
 */
export const removeScreenPresetsOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.removeScreenPresets')(function* (command: ScreenPresetRemoval) {
    yield* sendCommand(stageConnection, 'RemoveScreenPresets', encodeScreenPresetRemoval(command));
  });
};

/**
 * Stores drawings for the screens under names, which every layer of the generator `drawing` may show
 * (`SetScreenDrawings`), and gives whether the stage plays what shows them as asked. The stage answers once it has
 * built and stored them, up to seconds later, and only from then on may a layer name a new one.
 */
export const setScreenDrawingsOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.setScreenDrawings')(function* (command: ScreenDrawingsCommand) {
    return yield* programLights(stageConnection, 'SetScreenDrawings', encodeScreenDrawings(command));
  });
};

/**
 * Removes stored drawings by their names, one that is still being built too; what shows one goes on showing it
 * (`RemoveScreenDrawings`).
 */
export const removeScreenDrawingsOn = (stageConnection: StageConnection) => {
  return Effect.fn('StageRemote.removeScreenDrawings')(function* (command: ScreenDrawingRemoval) {
    yield* sendCommand(stageConnection, 'RemoveScreenDrawings', encodeScreenDrawingRemoval(command));
  });
};
