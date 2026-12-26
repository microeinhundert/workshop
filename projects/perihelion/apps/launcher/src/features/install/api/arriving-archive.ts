import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { ByteSize, Effect, FileSystem, Function, Option, Path, Ref, Stream } from 'effect';

import { checkRoom } from '#src/features/install/api/disk-room.ts';
import { libraryFolders, orUnusable } from '#src/features/install/api/library-folders.ts';
import type { ArchiveRest } from '#src/features/install/api/stage-releases.ts';
import { ArchiveDamaged, LibraryUnusable, SourceUnreachable } from '#src/features/install/model/install-failures.ts';
import { SourceFault } from '#src/features/install/model/source-failures.ts';
import type { StageRelease } from '#src/features/install/model/stage-release.ts';
import { fileSha256 } from '#src/shared/api/file-digest.ts';

/**
 * Hears how many bytes of an archive have arrived so far.
 */
export type OnArrived = (received: number) => Effect.Effect<void>;

/**
 * The file an archive arrives in.
 */
export const archiveFile = Effect.fnUntraced(function* ({ sha256 }: StageRelease) {
  const path = yield* Path.Path;
  const { archives } = yield* libraryFolders;

  return path.join(archives, sha256);
});

/**
 * Throws the file of an archive away and fails with what was wrong with it.
 */
const refuseArchive = Effect.fnUntraced(function* (release: StageRelease, cause: unknown) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* archiveFile(release);

  yield* fileSystem.remove(file, {
    force: true,
  });

  return yield* ArchiveDamaged.make({
    cause,
  });
});

/**
 * How many bytes of an archive have arrived. A file with more bytes than the archive has is thrown away, and none have.
 */
const arrivedBytes = Effect.fnUntraced(function* (release: StageRelease) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* archiveFile(release);
  const info = yield* absentWhenMissing(fileSystem.stat(file));

  const arrived = Option.match(info, {
    onNone: Function.constant(0),
    onSome: ({ size }) => {
      return ByteSize.toNumberUnsafe(size);
    },
  });

  if (arrived <= release.size) {
    return arrived;
  }

  yield* fileSystem.remove(file);

  return 0;
});

/**
 * Removes what has arrived of every other archive, which nothing would ever go on with.
 */
const clearOtherArchives = Effect.fnUntraced(function* ({ sha256 }: StageRelease) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { archives } = yield* libraryFolders;
  const names = yield* fileSystem.readDirectory(archives);

  yield* Effect.forEach(
    names,
    (name) => {
      if (name === sha256) {
        return Effect.void;
      }

      return fileSystem.remove(path.join(archives, name), {
        force: true,
        recursive: true,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * How many bytes of a release's archive are here already, once the disk has room for the rest and for the unpacked
 * Stage.
 */
export const prepareArchive = Effect.fn('prepareArchive')(function* (release: StageRelease) {
  const fileSystem = yield* FileSystem.FileSystem;
  const { archives } = yield* libraryFolders;

  yield* fileSystem.makeDirectory(archives, {
    recursive: true,
  });
  yield* clearOtherArchives(release);
  const arrived = yield* arrivedBytes(release);

  yield* checkRoom(release.size - arrived + release.unpackedSize);

  return arrived;
}, orUnusable);

/**
 * Writes the pieces of an archive behind what is here of it, and refuses the one that goes past its size.
 */
const writePieces = Effect.fnUntraced(function* (release: StageRelease, { bytes, start }: ArchiveRest, onArrived: OnArrived) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* archiveFile(release);
  const received = yield* Ref.make(start);

  const file = yield* fileSystem.open(path, {
    flag: start === 0 ? 'w' : 'a',
  });

  yield* Stream.runForEach(
    bytes,
    Effect.fnUntraced(function* (piece) {
      const total = yield* Ref.updateAndGet(received, (before) => {
        return before + piece.length;
      });

      if (total > release.size) {
        return yield* refuseArchive(
          release,
          SourceFault.make({
            message: 'More bytes arrived than the archive has.',
          }),
        );
      }

      yield* file.writeAll(piece);
      yield* onArrived(total);
    }),
  );

  return yield* Ref.get(received);
}, Effect.scoped);

/**
 * What a failed write means: that the disk is full where it has no room left for the rest by now, and otherwise that
 * the Launcher's folder cannot be used.
 */
const writeFailed = Effect.fnUntraced(function* (release: StageRelease, cause: unknown) {
  const arrived = yield* arrivedBytes(release);

  yield* checkRoom(release.size - arrived + release.unpackedSize);

  return yield* LibraryUnusable.make({
    cause,
  });
});

/**
 * Writes the rest of an archive behind what is here of it. What has arrived stays where the rest breaks off.
 */
export const receiveArchive = Effect.fn('receiveArchive')(function* (release: StageRelease, rest: ArchiveRest, onArrived: OnArrived) {
  const received = yield* writePieces(release, rest, onArrived).pipe(
    Effect.catchTag('PlatformError', (cause) => {
      return writeFailed(release, cause);
    }),
  );

  if (received < release.size) {
    return yield* SourceUnreachable.make({
      cause: SourceFault.make({
        message: `The answer ended after ${received} of ${release.size} bytes.`,
      }),
    });
  }
}, orUnusable);

/**
 * Checks that the archive that arrived is the one the list names, and throws it away where it is not.
 */
export const verifyArchive = Effect.fn('verifyArchive')(function* (release: StageRelease) {
  const file = yield* archiveFile(release);
  const sha256 = yield* fileSha256(file);

  if (sha256 !== release.sha256) {
    return yield* refuseArchive(
      release,
      SourceFault.make({
        message: `The archive's SHA-256 is ${sha256}.`,
      }),
    );
  }
}, orUnusable);

/**
 * Throws an archive away that cannot be unpacked although it is the one the list names.
 */
export const discardArchive = Effect.fn('discardArchive')(refuseArchive, orUnusable);
