// @public-surface: part of release-kit's public surface, so a change here updates its docs in the same change.

import { Command } from 'effect/cli';

import { configFlag } from '#src/app/cli/config-flag.ts';
import { releasePullRequestStage } from '#src/features/release-pull-request/lib/release-pull-request-stage.ts';

/**
 * `release-pr`: versions the Project whose configuration `--config` names with its
 * pending changesets and opens its release pull request on `changeset-release/<name>`,
 * or updates the one open; its number is the job's `pull-request` output.
 */
export const releasePrCommand = Command.make(
  'release-pr',
  {
    config: configFlag,
  },
  (flags) => {
    return releasePullRequestStage(flags.config);
  },
).pipe(Command.withDescription("Open or update the Project's release pull request on changeset-release/<name>"));
