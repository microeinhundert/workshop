import { Effect } from 'effect';

import { libraryFolders } from '#src/features/install/api/library-folders.ts';
import { DiskFull } from '#src/features/install/model/install-failures.ts';
import { FreeSpace } from '#src/shared/api/free-space.ts';

/**
 * Fails with `DiskFull` where the disk that holds the archives has less room than is needed.
 */
export const checkRoom = Effect.fn('checkRoom')(function* (needed: number) {
  const freeSpace = yield* FreeSpace;
  const { archives } = yield* libraryFolders;
  const free = yield* freeSpace.bytesAt(archives);

  if (needed > free) {
    return yield* DiskFull.make({
      missing: needed - free,
    });
  }
});
