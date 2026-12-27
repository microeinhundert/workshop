import { Schema } from 'effect';

/**
 * The check of a measure that takes `minimum` to `maximum`, both ends included, as the stage's guard ranges a field. A
 * refusal words it as the range, `Expected 0 to 1`, the one way a caller of the client and a person at the command line
 * read it.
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
 * A number that takes `minimum` to `maximum`, both ends included, or 0, which turns off what it sets. A refusal words
 * it as `Expected 0, or 2 to 24`.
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
