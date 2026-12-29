import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { ByteSize, Effect, FileSystem, Function, Option, Path, Ref, Stream } from 'effect';

import { checkRoom } from '#src/features/install/api/disk-room.ts';
import { libraryFolders, orUnusable } from '#src/features/install/api/library-folders.ts';
import type { ArchiveRest } from '#src/features/install/api/listed-versions.ts';
import { ArchiveDamaged, LibraryUnusable, SourceUnreachable } from '#src/features/install/model/install-failures.ts';
import { SourceFault } from '#src/features/version-list/model/source-failures.ts';
import type { Version } from '#src/features/version-list/model/version.ts';
import { fileSha256 } from '#src/shared/api/file-digest.ts';

/**
 * Hears how many bytes of an archive have arrived so far.
 */
export type OnArrived = (received: number) => Effect.Effect<void>;

/**
 * The file an archive arrives in.
 */
export const archiveFile = Effect.fnUntraced(function* ({ sha256 }: Version) {
  const path = yield* Path.Path;
  const { archives } = yield* libraryFolders;

  return path.join(archives, sha256);
});

/**
 * Throws the file of an archive away and fails with what was wrong with it.
 */
const refuseArchive = Effect.fnUntraced(function* (version: Version, cause: unknown) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* archiveFile(version);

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
const arrivedBytes = Effect.fnUntraced(function* (version: Version) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* archiveFile(version);
  const info = yield* absentWhenMissing(fileSystem.stat(file));

  const arrived = Option.match(info, {
    onNone: Function.constant(0),
    onSome: ({ size }) => {
      return ByteSize.toNumberUnsafe(size);
    },
  });

  if (arrived <= version.size) {
    return arrived;
  }

  yield* fileSystem.remove(file);

  return 0;
});

/**
 * Removes what has arrived of every other archive, which nothing would ever go on with.
 */
const clearOtherArchives = Effect.fnUntraced(function* ({ sha256 }: Version) {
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
 * How many bytes of a Version's archive are here already, once
 * the disk has room for the rest and for what the archive holds.
 */
export const prepareArchive = Effect.fn('prepareArchive')(function* (version: Version) {
  const fileSystem = yield* FileSystem.FileSystem;
  const { archives } = yield* libraryFolders;

  yield* fileSystem.makeDirectory(archives, {
    recursive: true,
  });
  yield* clearOtherArchives(version);
  const arrived = yield* arrivedBytes(version);

  yield* checkRoom(version.size - arrived + version.unpackedSize);

  return arrived;
}, orUnusable);

/**
 * Writes the pieces of an archive behind what is here of it, and refuses the one that goes past its size.
 */
const writePieces = Effect.fnUntraced(function* (version: Version, { bytes, start }: ArchiveRest, onArrived: OnArrived) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* archiveFile(version);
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

      if (total > version.size) {
        return yield* refuseArchive(
          version,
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
 * What a failed write means: that the disk is full where it has no room
 * left for the rest by now, and otherwise that the folder cannot be used.
 */
const writeFailed = Effect.fnUntraced(function* (version: Version, cause: unknown) {
  const arrived = yield* arrivedBytes(version);

  yield* checkRoom(version.size - arrived + version.unpackedSize);

  return yield* LibraryUnusable.make({
    cause,
  });
});

/**
 * Writes the rest of an archive behind what is here of it. What has arrived stays where the rest breaks off.
 */
export const receiveArchive = Effect.fn('receiveArchive')(function* (version: Version, rest: ArchiveRest, onArrived: OnArrived) {
  const received = yield* writePieces(version, rest, onArrived).pipe(
    Effect.catchTag('PlatformError', (cause) => {
      return writeFailed(version, cause);
    }),
  );

  if (received < version.size) {
    return yield* SourceUnreachable.make({
      cause: SourceFault.make({
        message: `The answer ended after ${received} of ${version.size} bytes.`,
      }),
    });
  }
}, orUnusable);

/**
 * Checks that the archive that arrived is the one the list names, and throws it away where it is not.
 */
export const verifyArchive = Effect.fn('verifyArchive')(function* (version: Version) {
  const file = yield* archiveFile(version);
  const sha256 = yield* fileSha256(file);

  if (sha256 !== version.sha256) {
    return yield* refuseArchive(
      version,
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
