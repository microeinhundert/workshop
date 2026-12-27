import { Schema } from 'effect';

import { InstallFailure } from '#src/features/install/model/install-failures.ts';
import { StageVersion } from '#src/features/install/model/stage-release.ts';

/**
 * How far the Stage is from being on this machine.
 */
export const InstallState = Schema.TaggedUnion({
  /**
   * Looking for the Stage on this machine, then for one to download.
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
    version: StageVersion,
  },
  /**
   * The archive is here, and is checked and unpacked.
   */
  Unpacking: {},
});

/**
 * How far the Stage is from being on this machine.
 */
export type InstallState = typeof InstallState.Type;
