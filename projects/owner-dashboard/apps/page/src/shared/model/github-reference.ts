import { DigitsNumberSchema } from '@microeinhundert/effect-kit';
import { Function, Option, Schema, SchemaGetter } from 'effect';

import { readableKey } from '#src/shared/model/readable.ts';

/**
 * Where every reference leads.
 */
const REPOSITORY_URL = 'https://github.com/microeinhundert/workshop';

/**
 * A reference as it is stored: a path into the repository. One that leads anywhere else is none.
 */
const StoredReferenceSchema = Schema.Struct({
  label: readableKey(Schema.NonEmptyString),
  to: Schema.TemplateLiteralParser([Schema.Literals(['issues', 'pull']), '/', DigitsNumberSchema]),
});

/**
 * An issue or a pull request, as a link shows it.
 */
const ShownReferenceSchema = Schema.Struct({
  label: Schema.String,
  number: Schema.Finite,
  url: Schema.String,
});

/**
 * An issue or a pull request.
 */
export type GithubReference = typeof ShownReferenceSchema.Type;

/**
 * Reads a stored reference. One without a label is called by its number.
 */
export const GithubReferenceSchema = StoredReferenceSchema.pipe(
  Schema.decodeTo(ShownReferenceSchema, {
    decode: SchemaGetter.transform(({ label, to: [kind, , number] }) => {
      return {
        label: Option.getOrElse(label, () => {
          return `${number}`;
        }),
        number,
        url: `${REPOSITORY_URL}/${kind}/${number}`,
      };
    }),
    encode: SchemaGetter.forbidden(Function.constant('The page only reads references')),
  }),
);
