import { Schema } from 'effect';

import { InstallFailure } from '#src/features/install/model/install-failures.ts';
import { VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * How far a product is from being on this machine.
 */
export const InstallState = Schema.TaggedUnion({
  /**
   * Looking for a Version on this machine, then for one to download.
   */
  Checking: {},
  Downloading: {
    received: Schema.Int,
    size: Schema.Int,
  },
  Failed: {
    failure: InstallFailure,
  },
  Installed: {
    version: VersionNumber,
  },
  /**
   * The archive is here, and is checked and unpacked.
   */
  Unpacking: {},
});

/**
 * How far a product is from being on this machine.
 */
export type InstallState = typeof InstallState.Type;
