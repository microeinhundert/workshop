import { Function, Schema, Struct } from 'effect';

import { ColourPreset, ColourPresetRemoval, ColourPresetsCommand } from '#src/shared/model/colour-preset.ts';
import { LightColour } from '#src/shared/model/light-colour.ts';
import { ChannelsColour, PresetColour } from '#src/shared/model/stage-colour.ts';

/**
 * `FPerihelionColorValue`, a colour by its own channels.
 */
export const WireLightColour = LightColour.pipe(
  Schema.encodeKeys({
    blue: 'B',
    green: 'G',
    red: 'R',
  }),
);

/**
 * The names of the fields of a colour that may follow a preset,
 * in either form: each names the other's too, to refuse them.
 */
const COLOUR_NAMES = {
  blue: 'B',
  green: 'G',
  preset: 'Preset',
  red: 'R',
} as const satisfies { readonly [Key in keyof typeof PresetColour.fields]: string };

/**
 * `FPerihelionColor`, a colour by its own channels or by the preset it
 * follows. One that gives both is not written, as the stage refuses it.
 */
export const WireColour = Schema.Union([ChannelsColour.pipe(Schema.encodeKeys(COLOUR_NAMES)), PresetColour.pipe(Schema.encodeKeys(COLOUR_NAMES))], {
  mode: 'oneOf',
});

/**
 * `FPerihelionColorPreset`, a colour under a name.
 */
export const WireColourPreset = ColourPreset.mapFields(
  Struct.evolve({
    color: Function.constant(WireLightColour),
  }),
).pipe(
  Schema.encodeKeys({
    color: 'Color',
    name: 'Name',
  }),
);

/**
 * `FPerihelionColorPresets`, the command of `SetColorPresets`.
 */
export const WireColourPresets = ColourPresetsCommand.mapFields(
  Struct.evolve({
    presets: Function.constant(Schema.Array(WireColourPreset)),
  }),
  {
    unsafePreserveChecks: true,
  },
).pipe(
  Schema.encodeKeys({
    presets: 'Presets',
  }),
);

/**
 * `FPerihelionColorPresetRemoval`, the command of `RemoveColorPresets`.
 */
export const WireColourPresetRemoval = ColourPresetRemoval.pipe(
  Schema.encodeKeys({
    names: 'Names',
  }),
);
