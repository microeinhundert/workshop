import { Schema } from 'effect';

import { PresetName } from '#src/shared/model/colour-preset.ts';
import { LightColour } from '#src/shared/model/light-colour.ts';

/**
 * A colour that follows a preset: it shows the preset's colour as it stands in every frame.
 */
export const PresetColour = Schema.Struct({
  preset: PresetName.annotate({
    description: 'The preset it follows: one the Desk stored, or the palette’s `Key` or `Accent`.',
  }),
});

/**
 * A colour that follows a preset.
 */
export type PresetColour = typeof PresetColour.Type;

/**
 * A colour as every command takes one: by its own channels, or by the preset it follows, never both.
 */
export const StageColour = Schema.Union([LightColour, PresetColour], {
  mode: 'oneOf',
});

/**
 * A colour as every command takes one.
 */
export type StageColour = typeof StageColour.Type;
