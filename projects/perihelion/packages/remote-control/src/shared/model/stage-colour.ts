// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { PresetName } from '#src/shared/model/colour-preset.ts';
import { Forbidden } from '#src/shared/model/forbidden-field.ts';
import { LightColour } from '#src/shared/model/light-colour.ts';

/**
 * A colour by its own channels, where a preset could stand in its place.
 */
export const ChannelsColour = Schema.Struct({
  preset: Forbidden,
  ...LightColour.fields,
});

/**
 * The channels a colour that follows a preset does not have.
 */
const NO_CHANNELS = {
  blue: Forbidden,
  green: Forbidden,
  red: Forbidden,
};

/**
 * A colour that follows a preset: it shows the preset's colour as it stands in every frame.
 */
export const PresetColour = Schema.Struct({
  ...NO_CHANNELS,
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
export const StageColour = Schema.Union([ChannelsColour, PresetColour], {
  mode: 'oneOf',
});

/**
 * A colour as every command takes one.
 */
export type StageColour = typeof StageColour.Type;
