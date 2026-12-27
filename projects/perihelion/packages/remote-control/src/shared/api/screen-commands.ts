import { Effect } from 'effect';

import { programLights } from '#src/shared/api/programmer-commands.ts';
import { WireScreenPresetRemoval, WireScreenPresets, WireScreens } from '#src/shared/api/screens-wire.ts';
import { commandEncoder, sendCommand, type StageConnection } from '#src/shared/api/stage-calls.ts';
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
