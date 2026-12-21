import { LightColour } from '@microeinhundert/perihelion-remote-control';
import { Schema, SchemaTransformation, Tuple } from 'effect';

/**
 * The three channels of a colour as text, apart by commas: `<red>,<green>,<blue>`. Each channel is a decimal number as
 * the template reads one, so blank text, a space, `0x1`, `0b1` or `1.` is no channel (which `Number()` would read as 0
 * or 1), while `+1` reads 1 and `.5` reads 0.5.
 */
const ChannelsText = Schema.TemplateLiteralParser([Schema.Finite, ',', Schema.Finite, ',', Schema.Finite]);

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
