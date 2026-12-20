import { Schema, SchemaTransformation, Tuple } from 'effect';

/**
 * A count of pixels along one side of a frame: a whole number above zero.
 */
const Pixels = Schema.Int.check(Schema.isGreaterThan(0));

/**
 * The size of a frame in pixels.
 */
export const Resolution = Schema.Struct({
  height: Pixels,
  width: Pixels,
});

/**
 * The size of a frame in pixels.
 */
export type Resolution = typeof Resolution.Type;

/**
 * A count of pixels as a command line writes it.
 */
const PixelsText = Schema.FiniteFromString.pipe(Schema.decodeTo(Pixels));

/**
 * A resolution in the form `<width>x<height>` (`2560x1440`), decoded into a {@link Resolution}.
 */
const ResolutionTemplate = Schema.TemplateLiteralParser([PixelsText, 'x', PixelsText]).pipe(
  Schema.decodeTo(
    Resolution,
    SchemaTransformation.transform({
      decode: (parts) => {
        return {
          height: Tuple.get(parts, 2),
          width: Tuple.get(parts, 0),
        };
      },
      encode: ({ height, width }) => {
        return Tuple.make<readonly [number, 'x', number]>(width, 'x', height);
      },
    }),
  ),
);

/**
 * A resolution as a command line passes it, any text, which decodes only in the form `<width>x<height>`.
 */
export const ResolutionText = Schema.String.pipe(Schema.decodeTo(ResolutionTemplate, SchemaTransformation.passthroughSupertype()));

/**
 * The resolution the game runs at when the command line names none: 1080p, the smaller of the two the frame times are
 * compared at.
 */
export const DEFAULT_RESOLUTION: Resolution = {
  height: 1080,
  width: 1920,
};

/**
 * A resolution as the engine's `-ResX` and `-ResY` switches take it.
 */
export const resolutionSwitches = ({ height, width }: Resolution) => {
  return [`-ResX=${width}`, `-ResY=${height}`];
};
