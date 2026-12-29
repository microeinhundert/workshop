import { Number, pipe, Schema, SchemaRepresentation, String } from 'effect';

/**
 * What the check of a composed text's length is known by in a schema's representation.
 */
const COMPOSED_LENGTH = '@microeinhundert/perihelion-remote-control/upToComposedLength';

/**
 * The check of a measure that takes `minimum` to `maximum`, both ends included, as the
 * stage's guard ranges a field. A refusal words it as the range, `Expected 0 to 1`,
 * the one way a caller of the client and a person at the command line read it.
 */
export const between = (minimum: number, maximum: number) => {
  return Schema.isBetween(
    {
      maximum,
      minimum,
    },
    {
      expected: `${minimum} to ${maximum}`,
    },
  );
};

/**
 * The check of a text that is not empty and has at most `maximum` characters, which the stage counts as JavaScript
 * does (UTF-16 code units). A refusal words it as `Expected 1 to 128 characters`.
 */
export const upToLength = (maximum: number) => {
  return Schema.isBetweenLength(1, maximum, {
    expected: `1 to ${maximum} characters`,
  });
};

/**
 * The check of {@link upToLength} of a text the stage composes before it counts (Unicode's form NFC): an accent written
 * as a character of its own, as a file's name on the Mac holds it, is no character more than one written with its
 * letter. JSON Schema has no keyword for such a count, and a `maxLength` would refuse a text the check takes, so its
 * document says the most in a keyword of its own, `maxComposedLength`, for the reference to read.
 */
export const upToComposedLength = (maximum: number, annotations?: Schema.Annotations.Filter) => {
  return Schema.makeFilter(
    (text: string) => {
      const { length } = pipe(text, String.normalize('NFC'));

      return Number.between(length, {
        maximum,
        minimum: 1,
      });
    },
    {
      expected: `1 to ${maximum} characters`,
      representation: {
        id: COMPOSED_LENGTH,
        payload: {
          maximum,
        },
      },
      toJsonSchema: () => {
        return [
          {
            maxComposedLength: maximum,
            minLength: 1,
          },
          true,
        ];
      },
      ...annotations,
    },
  );
};

/**
 * Restores {@link upToComposedLength} from the representation it keeps, by which a reader of a schema knows the check.
 */
export const upToComposedLengthReviver = SchemaRepresentation.makeReviverFilter(
  COMPOSED_LENGTH,
  Schema.Struct({
    maximum: Schema.Natural,
  }),
  ({ annotations, payload }) => {
    return upToComposedLength(payload.maximum, annotations);
  },
);

/**
 * A number that takes `minimum` to `maximum`, both ends included, or 0, which
 * turns off what it sets. A refusal words it as `Expected 0, or 2 to 24`.
 */
export const betweenOrOff = (measure: typeof Schema.Finite | typeof Schema.Int, minimum: number, maximum: number) => {
  const inRange = Schema.isBetween(
    {
      maximum,
      minimum,
    },
    {
      expected: `0, or ${minimum} to ${maximum}`,
    },
  );

  return Schema.Union([Schema.Literal(0), measure.check(inRange)]);
};

/**
 * The check of a measure that takes `minimum` or more, with no end above (a tempo, a head's index within its group,
 * which the entry's group bounds). A refusal words it as `Expected 0 or more`.
 */
export const atLeast = (minimum: number) => {
  return Schema.isGreaterThanOrEqualTo(minimum, {
    expected: `${minimum} or more`,
  });
};
