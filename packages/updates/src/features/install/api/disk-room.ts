import { Effect } from 'effect';

import { libraryFolders } from '#src/features/install/api/library-folders.ts';
import { DiskFull } from '#src/features/install/model/install-failures.ts';
import { FreeSpace } from '#src/shared/api/free-space.ts';

/**
 * How many bytes the disk that holds the archives has free.
 */
export const freeRoom = Effect.fn('freeRoom')(function* () {
  const freeSpace = yield* FreeSpace;
  const { archives } = yield* libraryFolders;

  return yield* freeSpace.bytesAt(archives);
});

/**
 * Fails with `DiskFull` where the disk that holds the archives has less room than is needed.
 */
export const checkRoom = Effect.fn('checkRoom')(function* (needed: number) {
  const free = yield* freeRoom();

  if (needed > free) {
    return yield* DiskFull.make({
      missing: needed - free,
    });
  }
});
