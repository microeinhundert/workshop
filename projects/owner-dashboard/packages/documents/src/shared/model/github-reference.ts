import { DigitsNumberSchema } from '@microeinhundert/effect-kit';
import { Function, Option, Schema, SchemaGetter } from 'effect';

import { readableKey } from '#src/shared/model/readable.ts';

/**
 * The repository every reference leads into.
 */
export const REPOSITORY = {
  name: 'workshop',
  owner: 'microeinhundert',
};

/**
 * Where every reference leads.
 */
const REPOSITORY_URL = `https://github.com/${REPOSITORY.owner}/${REPOSITORY.name}`;

/**
 * What a reference leads to, as the paths of GitHub name it.
 */
const ReferenceKindSchema = Schema.Literals(['issues', 'pull']);

/**
 * What a reference leads to, as the paths of GitHub name it.
 */
type ReferenceKind = typeof ReferenceKindSchema.Type;

/**
 * A reference as it is stored: a path into the repository. One that leads anywhere else is none.
 */
const StoredReferenceSchema = Schema.Struct({
  label: readableKey(Schema.NonEmptyString),
  to: Schema.TemplateLiteralParser([ReferenceKindSchema, '/', DigitsNumberSchema]),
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
 * What a link to an issue or a pull request needs.
 */
const shownReference = (kind: ReferenceKind, number: number, label: string) => {
  return {
    label,
    number,
    url: `${REPOSITORY_URL}/${kind}/${number}`,
  };
};

/**
 * An issue or a pull request.
 */
export type GithubReference = typeof ShownReferenceSchema.Type;

/**
 * Why a reference is never written back.
 */
const ONLY_READ = Function.constant('The page only reads references');

/**
 * Reads a stored reference. One without a label is called by its number.
 */
export const GithubReferenceSchema = StoredReferenceSchema.pipe(
  Schema.decodeTo(ShownReferenceSchema, {
    decode: SchemaGetter.transform(({ label, to: [kind, , number] }) => {
      const shownLabel = Option.getOrElse(label, () => {
        return `${number}`;
      });

      return shownReference(kind, number, shownLabel);
    }),
    encode: SchemaGetter.forbidden(ONLY_READ),
  }),
);

/**
 * Reads what is stored as its number alone.
 */
const numberedReference = (kind: ReferenceKind, name: string) => {
  return Schema.Union([Schema.Int, DigitsNumberSchema]).pipe(
    Schema.check(Schema.isGreaterThan(0)),
    Schema.decodeTo(ShownReferenceSchema, {
      decode: SchemaGetter.transform((number) => {
        return shownReference(kind, number, `${name} ${number}`);
      }),
      encode: SchemaGetter.forbidden(ONLY_READ),
    }),
  );
};

/**
 * Reads an issue that is stored as its number alone.
 */
export const IssueSchema = numberedReference('issues', 'Issue');

/**
 * Reads a pull request that is stored as its number alone.
 */
export const PullRequestSchema = numberedReference('pull', 'Pull request');

/**
 * A link to a pull request, as a session stores it.
 */
export const pullRequestLink = (number: number) => {
  return {
    label: `Pull request ${number}`,
    to: `pull/${number}`,
  };
};
