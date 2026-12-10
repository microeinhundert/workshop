import { Array, Function, Option, pipe, Predicate, Schema, SchemaTransformation, String } from 'effect';

/**
 * A repository as its host names it: the host, the owner (the last group above the repository) and the repository's
 * name, without the `.git` of a remote's address.
 */
export const RepositorySlug = Schema.Struct({
  host: Schema.String,
  name: Schema.String,
  owner: Schema.String,
});

/**
 * A repository slug.
 */
export type RepositorySlug = typeof RepositorySlug.Type;

/**
 * The host a shorthand names, since npm and `GITHUB_REPOSITORY` read `owner/name` as a GitHub repository.
 */
const SHORTHAND_HOST = 'github.com';

/**
 * npm's shorthand: `owner/name` or `github:owner/name`.
 */
const SHORTHAND = /^(?:github:)?(?<owner>[^/:@\s]+)\/(?<name>[^/:\s]+?)(?:\.git)?$/u;

/**
 * A remote's address over https, ssh or git (a URL with a scheme, or ssh's `user@host:path`): the host, then the owner
 * and the name as the last two segments of the path.
 */
const REMOTE_ADDRESS = /^(?:[a-z][a-z\d+.-]*:\/\/)?(?:[^@/\s]+@)?(?<host>[^/:@\s]+)(?::\d*)?[:/](?:[^\s]*\/)?(?<owner>[^/:\s]+)\/(?<name>[^/\s]+?)(?:\.git)?\/?$/iu;

/**
 * The slug a match of {@link SHORTHAND} or {@link REMOTE_ADDRESS} holds; a shorthand has no host of its own and names a
 * GitHub repository.
 */
const slugOfMatch = (match: RegExpMatchArray) => {
  const groups = match.groups;

  return Option.map(
    Option.all({
      name: Option.fromNullishOr(groups?.name),
      owner: Option.fromNullishOr(groups?.owner),
    }),
    ({ name, owner }) => {
      return {
        host: groups?.host ?? SHORTHAND_HOST,
        name,
        owner,
      };
    },
  );
};

/**
 * The repository an address or shorthand names: a remote's address over https, ssh or git
 * (`https://github.com/o/r.git`, `git@github.com:o/r.git`, `ssh://git@host:22/o/r`, npm's `git+https://…`), npm's
 * shorthand (`o/r`, `github:o/r`), which names a GitHub repository; none for text of another shape.
 */
export const parseRepositorySlug = (text: string): Option.Option<RepositorySlug> => {
  return pipe(
    text,
    String.match(SHORTHAND),
    Option.flatMap(slugOfMatch),
    Option.orElse(() => {
      return pipe(text, String.match(REMOTE_ADDRESS), Option.flatMap(slugOfMatch));
    }),
  );
};

/**
 * The URL or shorthand a manifest's `repository` holds: the string, or the `url` of the object.
 */
const fieldText = (
  field:
    | string
    | {
        readonly url?: string;
      },
) => {
  if (Predicate.isString(field)) {
    return Option.some(field);
  }

  return Option.fromUndefinedOr(field.url);
};

/**
 * The repository a manifest's `repository` field names, as a string or an object with a `url`; none for no field or one
 * that names no repository.
 */
export const parseRepositoryField = (
  field:
    | string
    | undefined
    | {
        readonly url?: string;
      },
) => {
  return pipe(Option.fromUndefinedOr(field), Option.flatMap(fieldText), Option.flatMap(parseRepositorySlug));
};

/**
 * The slug as `owner/name`, the form GitHub's REST paths, `gh --repo` and `GITHUB_REPOSITORY` use.
 */
export const repositorySlugText = ({ name, owner }: RepositorySlug) => {
  return `${owner}/${name}`;
};

/**
 * Exactly `owner/name`, as `GITHUB_REPOSITORY` holds it, decoded into a slug on GitHub; a URL or a longer path is
 * refused.
 */
export const RepositoryShorthand = Schema.String.check(Schema.isPattern(/^[^/\s]+\/[^/\s]+$/u)).pipe(
  Schema.decodeTo(
    RepositorySlug,
    SchemaTransformation.transform({
      decode: (text: string) => {
        const parts = String.split(text, '/');

        return {
          host: SHORTHAND_HOST,
          name: pipe(Array.get(parts, 1), Option.getOrElse(Function.constant(''))),
          owner: pipe(Array.get(parts, 0), Option.getOrElse(Function.constant(''))),
        };
      },
      encode: repositorySlugText,
    }),
  ),
);
