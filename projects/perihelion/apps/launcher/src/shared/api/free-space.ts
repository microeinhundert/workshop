import { statfs } from 'node:fs/promises';

import { Context, Effect, Layer, PlatformError } from 'effect';

/**
 * How much room a disk has.
 */
interface FreeSpacePort {
  /**
   * How many bytes the disk that holds a folder has free for this user.
   */
  readonly bytesAt: (folder: string) => Effect.Effect<number, PlatformError.PlatformError>;
}

/**
 * Asks Node how much room the disk that holds a folder has.
 */
const bytesAt = Effect.fn('FreeSpace.bytesAt')(function* (folder: string) {
  const { bavail, bsize } = yield* Effect.tryPromise({
    catch: (cause) => {
      return PlatformError.systemError({
        _tag: 'Unknown',
        cause,
        method: 'statfs',
        module: 'FileSystem',
        pathOrDescriptor: folder,
      });
    },
    try: () => {
      return statfs(folder);
    },
  });

  return bavail * bsize;
});

/**
 * How much room a disk has, which Effect's `FileSystem` does not say.
 */
export class FreeSpace extends Context.Service<FreeSpace, FreeSpacePort>()('@microeinhundert/perihelion-launcher/shared/api/free-space/FreeSpace') {
  static readonly layer = Layer.succeed(
    this,
    this.of({
      bytesAt,
    }),
  );
}
