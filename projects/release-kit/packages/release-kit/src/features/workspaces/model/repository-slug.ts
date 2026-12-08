import { Option, pipe, Predicate, String } from 'effect';

import type { RepositoryField } from '#src/features/workspaces/model/package-manifest.ts';

/**
 * A GitHub repository named by an https, ssh or git URL: its `owner/name` after `github.com/` or `github.com:`.
 */
const GITHUB_URL = /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\/?$/u;

/**
 * A GitHub repository named by npm's shorthand: `owner/name` or `github:owner/name`.
 */
const GITHUB_SHORTHAND = /^(?:github:)?([^/:@\s]+\/[^/:\s]+)$/u;

/**
 * The URL or shorthand a manifest's `repository` holds.
 */
const repositoryText = (field: RepositoryField) => {
  if (Predicate.isString(field)) {
    return Option.some(field);
  }

  return Option.fromUndefinedOr(field.url);
};

/**
 * The `owner/name` the text names, by URL or by shorthand.
 */
const slugOf = (text: string) => {
  return pipe(
    text,
    String.match(GITHUB_URL),
    Option.orElse(() => {
      return pipe(text, String.match(GITHUB_SHORTHAND));
    }),
    Option.flatMap((match) => {
      return Option.fromUndefinedOr(match[1]);
    }),
  );
};

/**
 * The GitHub repository, as lowercase `owner/name`, that a manifest's `repository` names: by an https, ssh or git URL
 * on github.com or by npm's `owner/name` or `github:owner/name` shorthand; none when it names no URL or another host.
 */
export const repositorySlug = (field: RepositoryField | undefined) => {
  return pipe(Option.fromUndefinedOr(field), Option.flatMap(repositoryText), Option.flatMap(slugOf), Option.map(String.toLowerCase));
};

/**
 * The `repository.url` npm's trusted publishing and provenance expect for a GitHub repository.
 */
export const repositoryUrl = (repository: string) => {
  return `git+https://github.com/${repository}.git`;
};
