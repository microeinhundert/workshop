import { PresetColour, StageColour } from '@microeinhundert/perihelion-remote-control';
import { Schema, SchemaParser, SchemaTransformation } from 'effect';

import { ColourText } from '#src/features/remote/model/colour-text.ts';

/**
 * The name of a preset as a person types it, read as the colour that follows it.
 */
const PresetText = PresetColour.fields.preset.pipe(
  Schema.decodeTo(
    Schema.toType(PresetColour),
    SchemaTransformation.transform({
      decode: (preset) => {
        return {
          preset,
        };
      },
      encode: ({ preset }) => {
        return preset;
      },
    }),
  ),
);

/**
 * Reads a preset's name.
 */
const decodePreset = SchemaParser.decodeEffect(PresetText);

/**
 * Writes the name of the preset a colour follows.
 */
const encodePreset = SchemaParser.encodeEffect(PresetText);

/**
 * Reads a colour's channels.
 */
const decodeChannels = SchemaParser.decodeEffect(ColourText);

/**
 * Writes a colour's channels.
 */
const encodeChannels = SchemaParser.encodeEffect(ColourText);

/**
 * Whether a text names a preset: every name starts with a letter, which no channel does.
 */
const isPresetText = Schema.is(Schema.String.check(Schema.isPattern(/^[A-Za-z]/u)));

/**
 * Whether a colour follows a preset.
 */
const isPresetColour = Schema.is(PresetColour);

/**
 * A colour as a person types it on the command line: a preset by its name (`House red`), or its channels
 * ({@link ColourText}). Each form refuses its text in its own words.
 */
export const StageColourText = Schema.String.pipe(
  Schema.decodeTo(
    Schema.toType(StageColour),
    SchemaTransformation.transformEffect<StageColour, string>({
      decode: (text, options) => {
        if (isPresetText(text)) {
          return decodePreset(text, options);
        }

        return decodeChannels(text, options);
      },
      encode: (colour, options) => {
        if (isPresetColour(colour)) {
          return encodePreset(colour, options);
        }

        return encodeChannels(colour, options);
      },
    }),
  ),
);
