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
 * A resolution in the form `<width>x<height>` (`2560x1440`), decoded into a {@link Resolution}. Each side is a whole
 * number as the template reads one, so a space or `0b101` is no side (which `Number()` would read as a number); the
 * text is checked first to be digits alone ({@link ResolutionText}).
 */
const ResolutionTemplate = Schema.TemplateLiteralParser([Pixels, 'x', Pixels]).pipe(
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
 * A resolution as a command line passes it, any text, which decodes only in the form `<width>x<height>` with each side
 * written in digits alone, as a count of pixels is: the template would also read a sign, a decimal point and
 * scientific notation (`+1920`, `1920.0`, `1e3`), none of which a person writes for a number of pixels.
 */
export const ResolutionText = Schema.String.check(
  Schema.isPattern(/^\d+x\d+$/u, {
    message: 'Expected <width>x<height> in digits, such as 2560x1440',
  }),
).pipe(Schema.decodeTo(ResolutionTemplate, SchemaTransformation.passthroughSupertype()));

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
