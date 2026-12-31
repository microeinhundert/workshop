import { Schema } from 'effect';

/**
 * The version of a document's format, the only one its Schema takes: a document of another version is refused
 * for it. It is a number of a range with one value, since the reference of the fields reads no literal number.
 */
export const formatVersion = (version: number) => {
  return Schema.Int.check(
    Schema.isBetween(
      {
        maximum: version,
        minimum: version,
      },
      {
        expected: `version ${version} of the format`,
      },
    ),
  ).annotate({
    description: `The version of the format, ${version}. The Stage refuses a document of another one.`,
  });
};
