import { Array, Option, Struct } from 'effect';

import { newestState } from '#src/features/observe/model/deployments.ts';
import type { ObservedFile, ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { lackedFiles } from '#src/features/plan/model/lacked-files.ts';

/**
 * What the gate of a release with release files reads: the files, each whole on the GitHub Release or not, whether npm
 * has published the version of the workspace's npm target (nothing where it has none), and whether the version's
 * rejection is recorded.
 */
interface GatedRelease {
  readonly files: readonly ObservedFile[];
  readonly npmPublished?: boolean;
  readonly rejected: boolean;
}

/**
 * Whether the gate of a release with release files is open, so that its draft may be published: every file is attached
 * whole, npm has published the version where an npm target shares the release, and no rejection is recorded. Never for
 * a release of which no file is known, since nothing would hold its draft back.
 */
export const opensGate = ({ files, npmPublished, rejected }: GatedRelease) => {
  if (rejected || npmPublished === false || Array.isReadonlyArrayEmpty(files)) {
    return false;
  }

  return Array.every(files, Struct.get('whole'));
};

/**
 * Whether all that is left of a version is npm's approval: its draft has every file, and its Deployment says that it
 * waits, so that a run finds nothing to do, and what follows npm's approval publishes it.
 */
export const waitsForNpm = ({ deployment, files, npmPublished }: ObservedFilesVersion) => {
  if (npmPublished !== false) {
    return false;
  }

  return Array.isReadonlyArrayEmpty(lackedFiles(files)) && Option.isSome(Option.flatMap(deployment, newestState));
};
