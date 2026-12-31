// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Array, Schema, String } from 'effect';

import { DESK_NAME_FORM, DeskName } from '#src/shared/model/desk-name.ts';
import { LightColour } from '#src/shared/model/light-colour.ts';
import { MOST_PRESETS, storedRefusal } from '#src/shared/model/stored-presets.ts';

/**
 * The name of a colour preset: a letter, then letters, digits, spaces, `-` and `_`, 32
 * characters at most. Two names that differ only in their capitals are one. `Key` and `Accent`
 * are the palette's two colours, which a colour may follow and no command stores or removes.
 */
export const PresetName = DeskName.pipe(Schema.brand('PresetName'));

/**
 * The name of a colour preset.
 */
export type PresetName = typeof PresetName.Type;

/**
 * The names of the palette's two colours, without capitals.
 */
const PALETTE_NAMES = ['key', 'accent'];

/**
 * Whether a name is one of the palette's two colours, which are always there and never stored.
 */
export const isPaletteName = (name: string) => {
  return Array.contains(PALETTE_NAMES, String.toLowerCase(name));
};

/**
 * A colour under a name, which every colour that names it follows.
 */
export const ColourPreset = Schema.Struct({
  color: LightColour.annotate({
    description: 'The colour.',
  }),
  name: PresetName.annotate({
    description: `The name. ${DESK_NAME_FORM}`,
  }),
});

/**
 * A colour under a name.
 */
export type ColourPreset = typeof ColourPreset.Type;

/**
 * Colours to store under their names (`setColourPresets`).
 */
export const ColourPresetsCommand = Schema.Struct({
  presets: Schema.Array(ColourPreset).annotate({
    description: `The presets, stored in order. A name the Desk holds takes the new colour, and everything that follows it shows that from the next frame on. The Desk holds ${MOST_PRESETS} beside the palette’s \`Key\` and \`Accent\`, which are never stored.`,
  }),
}).check(Schema.makeFilter(storedRefusal));

/**
 * Colours to store under their names.
 */
export type ColourPresetsCommand = typeof ColourPresetsCommand.Type;

/**
 * Colour presets to remove (`removeColourPresets`).
 */
export const ColourPresetRemoval = Schema.Struct({
  names: Schema.Array(PresetName).annotate({
    description: 'The names of the presets, each one the Desk stored. What followed one keeps the colour it had last.',
  }),
});

/**
 * Colour presets to remove.
 */
export type ColourPresetRemoval = typeof ColourPresetRemoval.Type;
