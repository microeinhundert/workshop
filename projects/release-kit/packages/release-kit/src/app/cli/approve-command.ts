import { Argument, Command } from 'effect/cli';

import { configFlag } from '#src/app/cli/config-flag.ts';
import { approveVersion } from '#src/features/approval/lib/approve-version.ts';
import { VersionReferenceSchema } from '#src/features/approval/model/version-reference.ts';

/**
 * `approve <package>@<version>`: run by a maintainer on their machine, with their npm and `gh` logins, it approves the
 * version's staged publish on npm and starts the release workflow that staged it, whose run publishes the version's
 * GitHub Release and marks its Deployment successful. It joins the command tree (`release-kit-command.ts`) once GitHub
 * and npm have live layers (#1285).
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
