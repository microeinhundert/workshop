import { RepositoryShorthand, repositorySlugText } from '@microeinhundert/git';
import { Config, Effect } from 'effect';

import { RepositoryUnknown } from '#src/shared/model/repository-failures.ts';

/**
 * The GitHub repository release-kit releases from, as `owner/name`: `GITHUB_REPOSITORY`, which GitHub Actions sets in
 * every job. A run outside a job sets it by hand.
 */
export const currentRepository = Config.schema(RepositoryShorthand, 'GITHUB_REPOSITORY').pipe(
  Effect.mapBoth({
    onFailure: (error) => {
      return RepositoryUnknown.make({
        fix: 'Run release-kit in a GitHub Actions job, which sets `GITHUB_REPOSITORY`, or set `GITHUB_REPOSITORY=<owner>/<name>` for a local run.',
        message: `release-kit cannot tell which GitHub repository it releases from: \`GITHUB_REPOSITORY\` does not name one (${error.message}).`,
      });
    },
    onSuccess: repositorySlugText,
  }),
);
