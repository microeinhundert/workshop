// @public-surface: part of release-kit's public surface, so a change here updates its docs in the same change.

import { Argument, Command, Flag } from 'effect/cli';

import { configFlag } from '#src/app/cli/config-flag.ts';
import { VersionReferenceSchema } from '#src/features/approval/model/version-reference.ts';
import { attachFiles } from '#src/features/attach/lib/attach-files.ts';

/**
 * `attach <package>@<version>`: run by a person in a checkout of a release's tag, with `GITHUB_TOKEN` set to their
 * GitHub token or `gh` signed in, it packs the files of the version that a person builds (`builder: 'person'`),
 * attaches them to its draft GitHub Release and starts the release workflow, which publishes the version once every
 * file is there. Run again, it goes on from what an earlier run left.
 */
export const attachCommand = Command.make(
  'attach',
  {
    config: configFlag,
    files: Flag.String('file').pipe(Flag.atLeast(0), Flag.withDescription('Attach only the file of this name, as the GitHub Release shows it; repeatable (default: every file a person builds that is missing)')),
    reference: Argument.String('reference').pipe(Argument.withSchema(VersionReferenceSchema), Argument.withDescription('The version whose files to attach, as <package>@<version>')),
  },
  attachFiles,
).pipe(Command.withDescription("Attach a version's files built on this machine to its draft GitHub Release and start the workflow that publishes it"));
