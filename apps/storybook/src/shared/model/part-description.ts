import { Array, Option, pipe, Schema, String } from 'effect';
import type { Parameters } from 'storybook/internal/types';

/**
 * Reads the comment over `meta` from where Storybook keeps it among the parameters of a part.
 */
const readParameters = Schema.decodeUnknownOption(
  Schema.Struct({
    docs: Schema.Struct({
      description: Schema.Struct({
        component: Schema.String,
      }),
    }),
  }),
);

/**
 * The start of a tag of a comment, such as `@summary`. Tags stand at its end, and are for tools.
 */
const TAG = /^@\w/mu;

/**
 * What the docs page of a part says of it: the comment over its `meta` without its tags, none where there is none.
 */
export const partDescription = (parameters: Parameters): Option.Option<string> => {
  return pipe(
    readParameters(parameters),
    Option.map(({ docs }) => {
      return pipe(docs.description.component, String.split(TAG), Array.headNonEmpty, String.trimEnd);
    }),
  );
};
