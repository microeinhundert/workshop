import { absentWhenMissing, folderEntries } from '@microeinhundert/effect-kit';
import { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { AnnouncementPart } from '@microeinhundert/perihelion-stage-files';
import { Array, ByteSize, DateTime, Effect, FileSystem, Function, Number, Option, Order, Path, pipe, type PlatformError, Schema, Struct, Tuple } from 'effect';

import { AnnouncementNotKept } from '#src/features/announcement/model/announcement-failures.ts';
import type { AnnouncementSounds } from '#src/features/announcement/model/announcement.ts';
import { soundLength } from '#src/features/announcement/model/wav-file.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * How much room the announcements may take: some hundred and fifty names.
 */
const MOST_KEPT = ByteSize.mebibytes(32);

/**
 * The size of a file that holds no sound, which a write that broke off may have left.
 */
const NO_SOUND = ByteSize.bytes(44);

/**
 * The folder an announcement is written into before it takes its place whole.
 */
const ARRIVING = 'arriving';

/**
 * Whether the name of a folder is that of an announcement. Nothing else in the folder is ours to remove.
 */
const isId = Schema.is(AnnouncementId);

/**
 * An announcement on the disk.
 */
interface KeptAnnouncement {
  readonly folder: string;
  readonly size: number;
  /**
   * When it was last asked for, in milliseconds since 1970.
   */
  readonly usedAt: number;
}

/**
 * Turns what the disk refused into the failure of an announcement.
 */
const orNotKept = Effect.mapError((cause: PlatformError.PlatformError) => {
  return AnnouncementNotKept.make({
    cause,
  });
});

/**
 * The folder of the announcements in that of the Launcher.
 */
const keptFolder = Effect.gen(function* () {
  const path = yield* Path.Path;
  const launcherFolder = yield* LauncherFolder;

  return path.join(launcherFolder, 'announcements');
});

/**
 * The folder of an announcement in it, named by its ID.
 */
const folderOf = Effect.fnUntraced(function* (id: AnnouncementId) {
  const path = yield* Path.Path;
  const parent = yield* keptFolder;

  return path.join(parent, id);
});

/**
 * The file of a part in the folder of its announcement.
 */
const fileOf = Effect.fnUntraced(function* (folder: string, part: AnnouncementPart) {
  const path = yield* Path.Path;

  return path.join(folder, `${part}.wav`);
});

/**
 * The size of each part of an announcement, none for one that is not there.
 */
const sizesIn = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* Effect.forEach(
    AnnouncementPart.literals,
    Effect.fnUntraced(function* (part) {
      const file = yield* fileOf(folder, part);
      const info = yield* absentWhenMissing(fileSystem.stat(file));

      return Option.map(info, Struct.get('size'));
    }),
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * Notes that an announcement was asked for just now, so that it is the last to go.
 */
const markUsed = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const now = yield* DateTime.nowAsDate;

  yield* fileSystem.utimes(folder, now, now);
});

/**
 * Whether an announcement is kept whole, which counts as asking
 * for it. One that another takes the room of meanwhile is not.
 */
export const isKept = Effect.fn('isKept')(function* (id: AnnouncementId) {
  const folder = yield* folderOf(id);
  const sizes = yield* sizesIn(folder);

  if (!Array.every(sizes, Option.exists(ByteSize.isGreaterThan(NO_SOUND)))) {
    return false;
  }

  const marked = yield* absentWhenMissing(markUsed(folder));

  return Option.isSome(marked);
}, orNotKept);

/**
 * How long a part of a kept announcement lasts, none where it is not
 * kept. Read off the size of its file, so nothing of the sound is read.
 */
export const keptLength = Effect.fn('keptLength')(function* (id: AnnouncementId, part: AnnouncementPart) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* folderOf(id);
  const file = yield* fileOf(folder, part);
  const info = yield* absentWhenMissing(fileSystem.stat(file));

  return Option.map(info, ({ size }) => {
    return soundLength(ByteSize.toNumberUnsafe(size));
  });
}, orNotKept);

/**
 * The bytes of a part of an announcement, none where it is not kept.
 */
export const readKept = Effect.fn('readKept')(function* (id: AnnouncementId, part: AnnouncementPart) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* folderOf(id);
  const file = yield* fileOf(folder, part);

  return yield* absentWhenMissing(fileSystem.readFile(file));
}, orNotKept);

/**
 * An announcement in the folder, none where it is gone by now.
 */
const keptIn = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* absentWhenMissing(fileSystem.stat(folder));
  const sizes = yield* sizesIn(folder);

  return Option.map(info, ({ mtime }): KeptAnnouncement => {
    return {
      folder,
      size: pipe(Array.getSomes(sizes), Array.map(ByteSize.toNumberUnsafe), Number.sumAll),
      usedAt: Option.match(mtime, {
        onNone: Function.constant(0),
        onSome: (date) => {
          return date.getTime();
        },
      }),
    };
  });
});

/**
 * The announcements that no longer fit into {@link MOST_KEPT}, once those that were asked for last have their room.
 */
const beyondLimit = (kept: readonly KeptAnnouncement[]) => {
  const newestFirst = Array.sortWith(
    kept,
    ({ usedAt }) => {
      return usedAt;
    },
    Order.flip(Order.Number),
  );

  const [, isBeyond] = Array.mapAccum(newestFirst, 0, (taken, { folder, size }) => {
    const total = taken + size;

    return Tuple.make(
      total,
      Option.liftPredicate(folder, () => {
        return total > ByteSize.toNumberUnsafe(MOST_KEPT);
      }),
    );
  });

  return Array.getSomes(isBeyond);
};

/**
 * Removes a folder and what is in it, where it exists.
 */
const clear = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.remove(folder, {
    force: true,
    recursive: true,
  });
});

/**
 * Removes the announcements that were not asked for the longest, until the rest fits.
 */
const makeRoom = Effect.fnUntraced(function* (parent: string) {
  const path = yield* Path.Path;
  const entries = yield* folderEntries(parent, isId);

  const kept = yield* Effect.forEach(
    entries,
    ({ name }) => {
      return keptIn(path.join(parent, name));
    },
    {
      concurrency: 'unbounded',
    },
  );

  yield* Effect.forEach(beyondLimit(Array.getSomes(kept)), clear, {
    concurrency: 1,
    discard: true,
  });
});

/**
 * Writes both parts of an announcement into a new folder, in place of what is there.
 */
const writeInto = Effect.fnUntraced(function* (folder: string, sounds: AnnouncementSounds) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* clear(folder);
  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });
  yield* Effect.forEach(
    AnnouncementPart.literals,
    Effect.fnUntraced(function* (part) {
      const file = yield* fileOf(folder, part);

      yield* fileSystem.writeFile(file, sounds[part]);
    }),
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );
});

/**
 * Keeps an announcement under its ID. It is written beside its place and moved there whole, so what a write leaves
 * that broke off is never found, and the next one clears it. One announcement is kept at a time.
 */
export const keep = Effect.fn('keep')(function* (id: AnnouncementId, sounds: AnnouncementSounds) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const parent = yield* keptFolder;
  const folder = yield* folderOf(id);
  const arriving = path.join(parent, ARRIVING);

  yield* writeInto(arriving, sounds);
  yield* clear(folder);
  yield* fileSystem.rename(arriving, folder);
  yield* markUsed(folder);
  yield* makeRoom(parent);
}, orNotKept);
