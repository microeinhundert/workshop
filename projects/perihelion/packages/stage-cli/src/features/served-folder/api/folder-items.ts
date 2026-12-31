import { absentWhenMissing, folderEntries } from '@microeinhundert/effect-kit';
import { hashOf, type OpenedFile, openFile } from '@microeinhundert/perihelion-stage-files';
import { Array, Effect, FileSystem, Function, Option, Order, Path, type Predicate, String, Struct } from 'effect';

import { type FolderItem, isUnchanged, type ItemPlace, knownItem, printOf } from '#src/features/served-folder/model/folder-item.ts';

/**
 * Whether an entry is a folder. A symbolic link to a folder is none, so it is not followed.
 */
const isFolder = ({ type }: FileSystem.DirectoryEntry) => {
  return type === 'Directory';
};

/**
 * Whether an entry may be the file of a Score. A symbolic link to a file is none, so it is not followed.
 */
const isScoreFile = ({ name, type }: FileSystem.DirectoryEntry) => {
  return type === 'File' && String.endsWith(name, '.json');
};

/**
 * The names of the entries of a folder that are looked for, in the order of the alphabet, none where it is missing.
 */
const namesIn = Effect.fnUntraced(function* (folder: string, isLookedFor: Predicate.Predicate<FileSystem.DirectoryEntry>) {
  const entries = yield* absentWhenMissing(folderEntries(folder));
  const found = Array.filter(Option.getOrElse(entries, Array.empty<FileSystem.DirectoryEntry>), isLookedFor);

  return Array.sort(Array.map(found, Struct.get('name')), Order.String);
});

/**
 * The names of the entries that are looked for in a folder of a folder, none where that is a link.
 */
const namesBelow = Effect.fnUntraced(function* (folder: string, name: string, isLookedFor: Predicate.Predicate<FileSystem.DirectoryEntry>) {
  const path = yield* Path.Path;
  const folders = yield* namesIn(folder, isFolder);

  if (!Array.contains(folders, name)) {
    return [];
  }

  return yield* namesIn(path.join(folder, name), isLookedFor);
});

/**
 * Where a folder may hold Tracks and Scores: a Track is a folder in `tracks/`, a Score a JSON file in `scores/`.
 */
const placesIn = Effect.fnUntraced(function* (folder: string) {
  const path = yield* Path.Path;
  const tracks = yield* namesBelow(folder, 'tracks', isFolder);
  const scores = yield* namesBelow(folder, 'scores', isScoreFile);

  return Array.appendAll(
    Array.map(tracks, (name): ItemPlace => {
      return {
        file: path.join(folder, 'tracks', name, 'sound.wav'),
        kind: 'Track',
        name: `tracks/${name}`,
      };
    }),
    Array.map(scores, (name): ItemPlace => {
      return {
        file: path.join(folder, 'scores', name),
        kind: 'Score',
        name: `scores/${name}`,
      };
    }),
  );
});

/**
 * What lies at a place, none where there is no file or where it is still being written. Its
 * content is read only where the file is another than it was when it was last looked at.
 */
const itemAt = Effect.fnUntraced(
  function* (place: ItemPlace, known: readonly FolderItem[]) {
    const opened = yield* openFile(place.file);

    if (Option.isNone(opened)) {
      return Option.none<FolderItem>();
    }

    const { bytes, info } = opened.value;
    const before = knownItem(known, place, info);

    if (Option.isSome(before)) {
      return before;
    }

    return Option.some<FolderItem>({
      ...place,
      hash: yield* hashOf(bytes),
      print: printOf(info),
    });
  },
  Effect.scoped,
  // The file was written while it was read, or went.
  Effect.catchReasons('PlatformError', {
    NotFound: Function.constant(Effect.succeedNone),
    UnexpectedEof: Function.constant(Effect.succeedNone),
  }),
);

/**
 * The Tracks and the Scores of a folder, named by its real path, without a link on
 * the way. What is known from an earlier look is not read again where its file is the
 * same. Fails with the platform's error where something that is there cannot be read.
 */
export const folderItems = Effect.fn('folderItems')(function* (folder: string, known: readonly FolderItem[]) {
  const places = yield* placesIn(folder);

  const items = yield* Effect.forEach(
    places,
    (place) => {
      return itemAt(place, known);
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(items);
});

/**
 * The file of an item, open for the scope, none where it is no longer the one
 * its hash was taken from, or where a link took the place of a folder on the way to it.
 */
export const openItem = Effect.fn('openItem')(
  function* (item: FolderItem) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const folder = path.dirname(item.file);
    const realFolder = yield* fileSystem.realPath(folder);

    if (realFolder !== folder) {
      return Option.none<OpenedFile>();
    }

    const opened = yield* openFile(item.file);

    return Option.filter(opened, ({ info }) => {
      return isUnchanged(item, info);
    });
  },
  absentWhenMissing,
  Effect.map(Option.flatten),
);

/**
 * The music of a Track, open for the scope as it is now, none where the Track has none or its sound is another by now.
 */
export const openMusic = Effect.fn('openMusic')(function* (track: FolderItem) {
  const path = yield* Path.Path;
  const sound = yield* openItem(track);

  if (Option.isNone(sound)) {
    return sound;
  }

  return yield* openFile(path.join(path.dirname(track.file), 'music.json'));
});
