import { Array, Struct } from 'effect';

import type { ObservedFile } from '#src/features/observe/model/observed-state.ts';

/**
 * What the gate of a release with release files reads: the files, each whole on the GitHub Release or not, and whether
 * the version's rejection is recorded.
 */
interface GatedRelease {
  readonly files: readonly ObservedFile[];
  readonly rejected: boolean;
}

/**
 * Whether the gate of a release with release files is open, so that its draft may be published: every file is attached
 * whole and no rejection is recorded. Never for a release of which no file is known, since nothing would hold its draft
 * back. It knows no npm sibling, whose version must be published on the registry first: a `files` target beside an npm
 * or Pages target of its workspace is refused as the configuration loads, and must stay so until the gate knows it.
 */
export const opensGate = ({ files, rejected }: GatedRelease) => {
  if (rejected || Array.isReadonlyArrayEmpty(files)) {
    return false;
  }

  return Array.every(files, Struct.get('whole'));
};
