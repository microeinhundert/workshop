import { Array, Option, Struct } from 'effect';

import type { NamedVersion } from '#src/features/config/model/named-version.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { newestState } from '#src/features/observe/model/deployments.ts';
import type { ObservedFile, ObservedFilesVersion, ObservedState, RemovedFiles } from '#src/features/observe/model/observed-state.ts';
import { lackedFiles } from '#src/features/plan/model/lacked-files.ts';
import { releasesFiles } from '#src/features/plan/model/release-lanes.ts';

/**
 * What a release says of the files released with it.
 */
interface FilesFact {
  /**
   * Given where it has some, left out where it has none.
   */
  readonly withFiles?: true;
}

/**
 * The versions still recorded of a removed `files` target.
 */
const recordedVersions = ({ versions }: RemovedFiles) => {
  return Array.map(versions, Struct.get('version'));
};

/**
 * Whether files are released with a version of a workspace, so that the gate of its files alone publishes its draft:
 * the configuration releases some, or it did when the version was drafted, which its Deployment of the files records
 * for as long as they are unreleased, whatever the configuration says since.
 */
export const filesFact = (config: ReleaseConfig, { removedFiles = [] }: Pick<ObservedState, 'removedFiles'>, { version, workspace }: NamedVersion): FilesFact => {
  const isRecorded = Array.some(removedFiles, (removed) => {
    return removed.workspace === workspace && Array.contains(recordedVersions(removed), version);
  });

  if (!isRecorded && !releasesFiles(config, workspace)) {
    return {};
  }

  return {
    withFiles: true,
  };
};

/**
 * What the gate of a release with release files reads: the files, each whole on the
 * GitHub Release or not, whether npm has published the version of the workspace's npm
 * target (nothing where it has none), and whether the version's rejection is recorded.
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
