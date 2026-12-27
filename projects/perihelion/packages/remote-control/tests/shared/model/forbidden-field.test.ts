import { describe, expectTypeOf, it } from '@effect/vitest';

import type { PresetName } from '#src/shared/model/colour-preset.ts';
import type { LightColour } from '#src/shared/model/light-colour.ts';
import type { ScreenLayer } from '#src/shared/model/screen-layer.ts';
import type { ScreenPresetName } from '#src/shared/model/screen-measures.ts';
import type { ScreenUse } from '#src/shared/model/screens-command.ts';
import type { StageColour } from '#src/shared/model/stage-colour.ts';

/**
 * What shows a stored picture.
 */
interface OfPreset {
  readonly preset: ScreenPresetName;
}

/**
 * What shows layers of its own.
 */
interface OfLayers {
  readonly layers: readonly ScreenLayer[];
}

/**
 * A colour that follows a preset.
 */
interface Following {
  readonly preset: PresetName;
}

describe('The types of what takes one of two forms', () => {
  it('take a use of the screens with a preset or with layers, never with both and never with neither', () => {
    expectTypeOf<OfPreset>().toExtend<ScreenUse>();
    expectTypeOf<OfLayers>().toExtend<ScreenUse>();
    expectTypeOf<OfLayers & OfPreset>().not.toExtend<ScreenUse>();
    expectTypeOf<Pick<ScreenUse, 'fit'>>().not.toExtend<ScreenUse>();
  });

  it('take a colour by its channels or by its preset, never by both and never by neither', () => {
    expectTypeOf<LightColour>().toExtend<StageColour>();
    expectTypeOf<Following>().toExtend<StageColour>();
    expectTypeOf<Following & LightColour>().not.toExtend<StageColour>();
    expectTypeOf<object>().not.toExtend<StageColour>();
  });
});
