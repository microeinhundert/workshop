// @public-surface: part of release-kit's public surface, so a change here updates its docs in the same change.

import { Argument, Command } from 'effect/cli';

import { configFlag } from '#src/app/cli/config-flag.ts';
import { approveVersion } from '#src/features/approval/lib/approve-version.ts';
import { VersionReferenceSchema } from '#src/features/approval/model/version-reference.ts';

/**
 * `approve <package>@<version>`: run by a maintainer on their machine, with their npm login,
 * `GITHUB_TOKEN` set to their GitHub token (`gh auth token`) and `GITHUB_REPOSITORY` naming the
 * repository, it approves the version's staged publish on npm and starts the release workflow that
 * staged it, whose run publishes the version's GitHub Release and marks its Deployment successful.
 */
export const approveCommand = Command.make(
  'approve',
  {
    config: configFlag,
    reference: Argument.String('reference').pipe(Argument.withSchema(VersionReferenceSchema), Argument.withDescription('The version to approve, as <package>@<version>')),
  },
  (input) => {
    return approveVersion(input.config, input.reference);
  },
).pipe(Command.withDescription("Approve a version's staged publish on npm and start the release workflow that finishes it"));
