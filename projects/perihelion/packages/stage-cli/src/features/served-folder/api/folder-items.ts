import { absentWhenMissing, folderEntries } from '@microeinhundert/effect-kit';
import { hashOf, type OpenedFile, openFile } from '@microeinhundert/perihelion-stage-files';
import { Array, Effect, FileSystem, Option, Order, Path, type Predicate, Result, String, Struct } from 'effect';

import { type FolderItem, isUnchanged, type ItemPlace, printOf, seenBefore, type SeenFile } from '#src/features/served-folder/model/folder-item.ts';
import { type FolderLook, foundItem, foundUnreadable, foundUnsettled, NOTHING_FOUND, together } from '#src/features/served-folder/model/folder-look.ts';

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
 * Where a folder may hold Tracks: each is a folder in `tracks/`.
 */
const trackPlaces = Effect.fnUntraced(function* (folder: string) {
  const path = yield* Path.Path;
  const names = yield* namesBelow(folder, 'tracks', isFolder);

  return Array.map(names, (name): ItemPlace => {
    return {
      file: path.join(folder, 'tracks', name, 'sound.wav'),
      kind: 'Track',
      name: `tracks/${name}`,
    };
  });
});

/**
 * Where a folder may hold Scores: each is a JSON file in `scores/`.
 */
const scorePlaces = Effect.fnUntraced(function* (folder: string) {
  const path = yield* Path.Path;
  const names = yield* namesBelow(folder, 'scores', isScoreFile);

  return Array.map(names, (name): ItemPlace => {
    return {
      file: path.join(folder, 'scores', name),
      kind: 'Score',
      name: `scores/${name}`,
    };
  });
});

/**
 * What an open file is since the look before: an item, whose content is read only where it is no
 * item yet, or a file that may still be written, as one is that is empty or changes while it is read.
 */
const lookAtFile = Effect.fnUntraced(function* (place: ItemPlace, { bytes, info, size }: OpenedFile, { items, unsettled }: FolderLook) {
  const known = seenBefore(items, place, info);

  if (Option.isSome(known)) {
    return foundItem(known.value);
  }

  const seen: SeenFile = {
    ...place,
    print: printOf(info),
  };

  if (size === 0 || Option.isNone(seenBefore(unsettled, place, info))) {
    return foundUnsettled(seen);
  }

  return yield* hashOf(bytes).pipe(
    Effect.map((hash) => {
      return foundItem({
        ...seen,
        hash,
      });
    }),
    Effect.catchReason('PlatformError', 'UnexpectedEof', () => {
      return Effect.succeed(foundUnsettled(seen));
    }),
  );
});

/**
 * Looks at one place of a folder. Where its file cannot be read, what the look before found there stays.
 */
const lookAtPlace = Effect.fnUntraced(
  function* (place: ItemPlace, before: FolderLook) {
    const opened = yield* openFile(place.file);

    if (Option.isNone(opened)) {
      return NOTHING_FOUND;
    }

    return yield* lookAtFile(place, opened.value, before);
  },
  Effect.scoped,
  (looking, { file }, before) => {
    return Effect.catchTag(looking, 'PlatformError', ({ message }) => {
      return Effect.succeed(
        foundUnreadable(
          before,
          (place) => {
            return place.file === file;
          },
          message,
        ),
      );
    });
  },
);

/**
 * Where a folder may hold what is of a kind.
 */
const placesOf = (folder: string, kind: ItemPlace['kind']) => {
  if (kind !== 'Track') {
    return scorePlaces(folder);
  }

  return trackPlaces(folder);
};

/**
 * Looks for what is of a kind in a folder. Where its folder
 * cannot be listed, all that the look before found of it stays.
 */
const lookForKind = Effect.fnUntraced(function* (folder: string, kind: ItemPlace['kind'], before: FolderLook) {
  const places = yield* Effect.result(placesOf(folder, kind));

  if (Result.isFailure(places)) {
    return foundUnreadable(
      before,
      (place) => {
        return place.kind === kind;
      },
      places.failure.message,
    );
  }

  const looks = yield* Effect.forEach(
    places.success,
    (place) => {
      return lookAtPlace(place, before);
    },
    {
      concurrency: 1,
    },
  );

  return together(looks);
});

/**
 * Looks for the Tracks and the Scores of a folder, named by its real path, without
 * a link on the way. A file gets its ID once it is the same as at the look before.
 * What cannot be read is told of, and keeps nothing else from being found.
 */
export const lookInFolder = Effect.fn('lookInFolder')(function* (folder: string, before: FolderLook) {
  const tracks = yield* lookForKind(folder, 'Track', before);
  const scores = yield* lookForKind(folder, 'Score', before);

  return together([tracks, scores]);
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
