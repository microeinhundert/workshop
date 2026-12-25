import { Schema } from 'effect';

import { LightColour } from '#src/shared/model/light-colour.ts';

/**
 * The name of a colour preset: a letter, then letters, digits, spaces, `-` and `_`, 32 characters at most. Two names
 * that differ only in their capitals are one. `Key` and `Accent` are the palette's two colours, which a colour may
 * follow and no command stores or removes.
 */
export const PresetName = Schema.String.check(
  Schema.isPattern(/^[A-Za-z][A-Za-z0-9 _-]{0,31}$/u, {
    expected: 'a letter, then letters, digits, spaces, - and _, 32 characters at most',
  }),
).pipe(Schema.brand('PresetName'));

/**
 * The name of a colour preset.
 */
export type PresetName = typeof PresetName.Type;

/**
 * A colour under a name, which every colour that names it follows.
 */
export const ColourPreset = Schema.Struct({
  color: LightColour.annotate({
    description: 'The colour.',
  }),
  name: PresetName.annotate({
    description: 'The name: a letter, then letters, digits, spaces, `-` and `_`, 32 characters at most. Two names that differ only in their capitals are one.',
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
    description: 'The presets, stored in order. A name the Desk holds takes the new colour, and everything that follows it shows that from the next frame on. The Desk holds 64 beside the palette’s `Key` and `Accent`, which are never stored.',
  }),
});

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
