// @public-surface: part of release-kit's public surface, so a change here updates its docs in the same change.

import { Argument, Command, Flag } from 'effect/cli';

import { configFlag } from '#src/app/cli/config-flag.ts';
import { deployVersion } from '#src/features/approval/lib/deploy-version.ts';
import { VersionReferenceSchema } from '#src/features/approval/model/version-reference.ts';

/**
 * `deploy <package>@<version> --lane <lane>`: run by a maintainer on their machine, with their npm login,
 * `GITHUB_TOKEN` set to their GitHub token (`gh auth token`) and `GITHUB_REPOSITORY` naming the repository, it deploys
 * a published version to a lane (a promotion, a rollback, or the sign-off of a promotion awaiting it) and records it
 * as a Deployment, as the manual run with `target`, `version` and `lane` does.
 */
export const deployCommand = Command.make(
  'deploy',
  {
    config: configFlag,
    lane: Flag.String('lane').pipe(Flag.withDescription('The lane to deploy to')),
    reference: Argument.String('reference').pipe(Argument.withSchema(VersionReferenceSchema), Argument.withDescription('The version to deploy, as <package>@<version>')),
  },
  (input) => {
    return deployVersion(input.config, input.reference, input.lane);
  },
).pipe(Command.withDescription('Deploy a published version to a lane by moving its dist-tag, and record the Deployment'));
