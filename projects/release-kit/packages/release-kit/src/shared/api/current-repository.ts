import { Config, Effect, Schema } from 'effect';

import { RepositoryUnknown } from '#src/shared/model/repository-failures.ts';

/**
 * A GitHub repository as `owner/name`.
 */
const RepositorySlugSchema = Schema.String.check(Schema.isPattern(/^[^/\s]+\/[^/\s]+$/u));

/**
 * The GitHub repository release-kit releases from, as `owner/name`: `GITHUB_REPOSITORY`, which GitHub Actions sets in
 * every job. A run outside a job sets it by hand.
 */
export const currentRepository = Config.schema(RepositorySlugSchema, 'GITHUB_REPOSITORY').pipe(
  Effect.mapError((error) => {
    return RepositoryUnknown.make({
      fix: 'Run release-kit in a GitHub Actions job, which sets `GITHUB_REPOSITORY`, or set `GITHUB_REPOSITORY=<owner>/<name>` for a local run.',
      message: `release-kit cannot tell which GitHub repository it releases from: \`GITHUB_REPOSITORY\` does not name one (${error.message}).`,
    });
  }),
);
