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
 * The check of a measure that takes `minimum` or more, with no end above (a tempo, a head's index within its group,
 * which the entry's group bounds). A refusal words it as `Expected 0 or more`.
 */
export const atLeast = (minimum: number) => {
  return Schema.isGreaterThanOrEqualTo(minimum, {
    expected: `${minimum} or more`,
  });
};
