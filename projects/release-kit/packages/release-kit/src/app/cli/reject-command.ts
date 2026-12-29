// @public-surface: part of release-kit's public surface, so a change here updates its docs in the same change.

import { Argument, Command } from 'effect/cli';

import { configFlag } from '#src/app/cli/config-flag.ts';
import { rejectVersion } from '#src/features/approval/lib/reject-version.ts';
import { VersionReferenceSchema } from '#src/features/approval/model/version-reference.ts';

/**
 * `reject <package>@<version>`: run by a maintainer on their machine, with their npm login,
 * `GITHUB_TOKEN` set to their GitHub token (`gh auth token`) and `GITHUB_REPOSITORY` naming the
 * repository, it rejects the version's staged publish on npm, records the rejection on its Deployment
 * and deletes its draft GitHub Release; the tag stays, and the version is never staged again.
 */
export const rejectCommand = Command.make(
  'reject',
  {
    config: configFlag,
    reference: Argument.String('reference').pipe(Argument.withSchema(VersionReferenceSchema), Argument.withDescription('The version to reject, as <package>@<version>')),
  },
  (input) => {
    return rejectVersion(input.config, input.reference);
  },
).pipe(Command.withDescription("Reject a version's staged publish on npm, record the rejection and delete its draft GitHub Release"));
