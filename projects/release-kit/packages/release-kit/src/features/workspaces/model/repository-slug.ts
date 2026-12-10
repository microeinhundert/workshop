import { parseRepositoryField, repositorySlugText } from '@microeinhundert/git';
import type { RepositoryField } from '@microeinhundert/workspaces';
import { Option, String } from 'effect';

/**
 * The host release-kit releases from: GitHub's.
 */
const GITHUB_HOST = 'github.com';

/**
 * The GitHub repository, as lowercase `owner/name`, that a manifest's `repository` names: by an https, ssh or git URL
 * on github.com or by npm's `owner/name` or `github:owner/name` shorthand; none when it names no URL or another host.
 */
export const repositorySlug = (field: RepositoryField | undefined) => {
  return parseRepositoryField(field).pipe(
    Option.filter(({ host }) => {
      return String.toLowerCase(host) === GITHUB_HOST;
    }),
    Option.map((slug) => {
      return String.toLowerCase(repositorySlugText(slug));
    }),
  );
};

/**
 * The `repository.url` npm's trusted publishing and provenance expect for a GitHub repository.
 */
export const repositoryUrl = (repository: string) => {
  return `git+https://github.com/${repository}.git`;
};
