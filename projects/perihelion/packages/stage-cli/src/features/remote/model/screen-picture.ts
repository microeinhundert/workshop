import type { ScreenLayer, ScreenPresetName, ScreenUse } from '@microeinhundert/perihelion-remote-control';
import { Array, Option, Result, Struct } from 'effect';

import { ProgrammerTargetUnnamed } from '#src/features/remote/model/remote-failures.ts';

/**
 * The flags of `set-screens` that give the picture: a stored one by its name, or the layers of one of its own.
 */
export interface ScreenPicture {
  readonly layers: readonly ScreenLayer[];
  readonly preset: Option.Option<ScreenPresetName>;
}

/**
 * Where and how a use shows its picture.
 */
type ShownHow = Omit<ScreenUse, 'layers' | 'preset'>;

/**
 * The use of `setScreens` that shows the picture the flags give. Fails with `ProgrammerTargetUnnamed` where they give
 * none, or both a preset and layers, which the stage refuses.
 */
export const requireScreenUse = ({ layers, preset }: ScreenPicture, shownHow: ShownHow): Result.Result<ScreenUse, ProgrammerTargetUnnamed> => {
  if (Option.isSome(preset) && Array.isReadonlyArrayEmpty(layers)) {
    return Result.succeed(
      Struct.assign(shownHow, {
        preset: preset.value,
      }),
    );
  }

  if (Option.isNone(preset) && Array.isReadonlyArrayNonEmpty(layers)) {
    return Result.succeed(
      Struct.assign(shownHow, {
        layers,
      }),
    );
  }

  return Result.fail(
    ProgrammerTargetUnnamed.make({
      message: 'Say what the panels show: --preset <name> for a stored picture, or --layer <json> for each layer of one of your own, 1 to 4, the lowest first',
    }),
  );
};
