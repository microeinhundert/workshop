import { BladeAngle, Level } from '@microeinhundert/perihelion-remote-control';
import { Schema, SchemaTransformation, Tuple } from 'effect';

/**
 * A framing blade's insertion and angle as text, apart by a comma: `<insertion>,<angle>`. Each is a decimal number as
 * the template reads one, so blank text, a space, `0x1` or `1.` is no number (which `Number()` would read as 0 or 1).
 */
const InsertionAngleText = Schema.TemplateLiteralParser([Schema.Finite, ',', Schema.Finite]);

/**
 * A framing blade as a person types it on the command line, how far it is in, 0 (out) to 1 (past the centre), and its
 * angle, -30 to 30 degrees, apart by a comma (`0.4,-10`), read as the stage's blade with both set.
 */
export const BladeText = Schema.String.pipe(
  Schema.decodeTo(InsertionAngleText, SchemaTransformation.passthroughSupertype()),
  Schema.decodeTo(
    Schema.Struct({
      angle: BladeAngle,
      insertion: Level,
    }),
    SchemaTransformation.transform({
      decode: ([insertion, , angle]) => {
        return {
          angle,
          insertion,
        };
      },
      encode: (blade) => {
        return Tuple.make(blade.insertion, ',', blade.angle);
      },
    }),
  ),
);

/**
 * A framing blade as a person types it, with its insertion and its angle.
 */
export type BladeText = typeof BladeText.Type;
