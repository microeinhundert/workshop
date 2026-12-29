import { Schema } from 'effect';

import { VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * How far a newer Version is from taking the place of the installed one. It has no failure: one that fails to arrive
 * leaves the installed Version in use, and is looked for again.
 */
export const UpdateState = Schema.TaggedUnion({
  /**
   * Asking the source whether it has a newer Version.
   */
  Checking: {},
  Downloading: {
    received: Schema.Int,
    size: Schema.Int,
    version: VersionNumber,
  },
  /**
   * No newer Version is known of, or none is looked for yet.
   */
  Idle: {},
  /**
   * The app was built without a source, so no newer Version ever comes.
   */
  Off: {},
  /**
   * The newer Version is installed beside the one before it, and is the one that starts next.
   */
  Ready: {
    version: VersionNumber,
  },
  /**
   * A Version did not start, so it is never started again and the one before it is in use. It is told until the next
   * start, or until a newer Version is ready.
   */
  SetAside: {
    inUse: VersionNumber,
    version: VersionNumber,
  },
  /**
   * The archive is here, and is checked and unpacked.
   */
  Unpacking: {
    version: VersionNumber,
  },
  /**
   * The disk has too little room for the newer Version, which is fetched as soon as there is enough. Nothing is removed
   * for it.
   */
  WaitingForRoom: {
    /**
     * How many bytes have to be freed.
     */
    missing: Schema.Int,
    version: VersionNumber,
  },
});

/**
 * How far a newer Version is from taking the place of the installed one.
 */
export type UpdateState = typeof UpdateState.Type;
