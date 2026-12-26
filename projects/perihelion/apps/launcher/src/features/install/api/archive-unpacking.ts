import { absentWhenUnreadable, runBoundedProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Duration, Effect, FileSystem, Option, Path, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { ArchiveDamaged } from '#src/features/install/model/install-failures.ts';
import { UnpackingRanOutOfSpace, UnpackingRefused, UnpackingUnfinished } from '#src/features/install/model/unpacking-failures.ts';

/**
 * The system's own program for archives, which keeps modes and symbolic links as the Stage's app bundle needs them.
 */
const TAR = '/usr/bin/tar';

/**
 * How long unpacking may take: gigabytes on a slow disk.
 */
const UNPACKING_DEADLINE = Duration.minutes(15);

/**
 * What the program prints where the disk has no room left, in the language `LC_ALL` asks for.
 */
const NO_SPACE_LEFT = 'No space left on device';

/**
 * Unpacks a `.tar.gz` into an empty folder, with the modes and links it holds. It fails with `ArchiveDamaged` where the
 * program refuses the archive.
 */
export const unpackArchive = Effect.fn('unpackArchive')(function* (archive: string, folder: string) {
  const tar = ChildProcess.make(TAR, ['-xpzf', archive, '-C', folder, '--no-same-owner'], {
    env: {
      LC_ALL: 'C',
    },
    extendEnv: true,
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });

  const { exitCode, stderr } = yield* runBoundedProcess(tar, UNPACKING_DEADLINE).pipe(
    Effect.mapError(({ message, reason }) => {
      return UnpackingUnfinished.make({
        message: `${TAR} ${message}`,
        reason,
      });
    }),
  );

  if (exitCode === 0) {
    return;
  }

  if (String.includes(stderr, NO_SPACE_LEFT)) {
    return yield* UnpackingRanOutOfSpace.make({});
  }

  return yield* ArchiveDamaged.make({
    cause: UnpackingRefused.make({
      message: stderr,
    }),
  });
});

/**
 * Whether a folder holds a file at a path inside it.
 */
export const holdsFile = Effect.fnUntraced(function* (folder: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const info = yield* absentWhenUnreadable(fileSystem.stat(path.join(folder, file)));

  return Option.exists(info, ({ type }) => {
    return type === 'File';
  });
});
