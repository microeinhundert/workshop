import { LightColour } from '@microeinhundert/perihelion-remote-control';
import { Schema, SchemaTransformation, Tuple } from 'effect';

/**
 * The three channels of a colour as text, apart by commas: `<red>,<green>,<blue>`.
 */
const ChannelsText = Schema.TemplateLiteralParser([Schema.FiniteFromString, ',', Schema.FiniteFromString, ',', Schema.FiniteFromString]);

/**
 * A colour as a person types it on the command line, its linear red, green and blue from 0 to 1 apart by commas
 * (`1,0.1,0.05`), read as the stage's colour.
 */
export const ColourText = Schema.String.pipe(
  Schema.decodeTo(ChannelsText, SchemaTransformation.passthroughSupertype()),
  Schema.decodeTo(
    LightColour,
    SchemaTransformation.transform({
      decode: ([red, , green, , blue]) => {
        return {
          blue,
          green,
          red,
        };
      },
      encode: (colour) => {
        return Tuple.make(colour.red, ',', colour.green, ',', colour.blue);
      },
    }),
  ),
);
