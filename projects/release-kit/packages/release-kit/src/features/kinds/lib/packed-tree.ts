import { Array, Effect, FileSystem, Function, HashMap, Match, Option, Path, type PlatformError, String, Tuple } from 'effect';

import type { ArchiveLink } from '#src/features/kinds/model/archive-links.ts';
import { ReleaseFileRefused } from '#src/features/kinds/model/release-file-failures.ts';

/**
 * A file, folder or link to pack: its names from the archive's top, its path on disk, what it is with what tells
 * whether it changed (a file's size and time, a link's target), and the link it is, if it is one.
 */
interface PackedPlace {
  readonly at: readonly string[];
  readonly link: Option.Option<ArchiveLink>;
  readonly source: string;
  readonly state: string;
}

/**
 * What a file or folder to pack holds, itself included.
 */
export type PackedTree = readonly PackedPlace[];

/**
 * The state of every folder: what is in it are places of their own.
 */
const FOLDER_STATE = 'folder';

/**
 * The refusal of a path that cannot be read.
 */
const unreadable = (source: string) => {
  return Effect.mapError((error: PlatformError.PlatformError) => {
    return ReleaseFileRefused.make({
      fix: 'Check that this user can read it and that nothing writes there while it is packed, then run release-kit again.',
      message: `${source}, which is to be packed, could not be read: ${error.message}.`,
    });
  });
};

/**
 * Refuses a name `tar` would not pack as it is: macOS keeps a file's attributes in one that starts with `._`, so its
 * `tar` leaves such a file out, and takes one in an archive for the attributes of another, both without a word.
 */
const packableName = Effect.fnUntraced(function* (source: string, name: string) {
  if (String.startsWith(name, '._')) {
    return yield* ReleaseFileRefused.make({
      fix: 'Delete it, or have the build name it otherwise, then run release-kit again.',
      message: `${source} cannot be packed: its name starts with \`._\`, which macOS keeps for the attributes of other files, so \`tar\` would leave it out without a word.`,
    });
  }
});

/**
 * A link as it is: its target, and whether it leads anywhere on this disk.
 */
const readLinkPlace = Effect.fnUntraced(function* (source: string, at: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const target = yield* fileSystem.readLink(source).pipe(unreadable(source));
  const leads = yield* Effect.isSuccess(fileSystem.stat(source));

  const place: PackedPlace = {
    at,
    link: Option.some({
      at,
      leads,
      target,
    }),
    source,
    state: `link to ${target}`,
  };

  return Array.of(place);
});

/**
 * A place that is no link, in a state.
 */
const plainPlace = (source: string, at: readonly string[], state: string): PackedPlace => {
  return {
    at,
    link: Option.none(),
    source,
    state,
  };
};

/**
 * The state of a file: its size and the time it was last written.
 */
const fileState = (info: FileSystem.File.Info) => {
  const written = Option.match(info.mtime, {
    onNone: Function.constant(''),
    onSome: (time) => {
      return time.toISOString();
    },
  });

  return `file of ${info.size} from ${written}`;
};

/**
 * What a folder holds and the folder itself, each name in it read by `read`.
 */
const readFolder = Effect.fnUntraced(function* <Requirements>(source: string, at: readonly string[], read: (name: string) => Effect.Effect<PackedTree, ReleaseFileRefused, Requirements>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const names = yield* fileSystem.readDirectory(source).pipe(unreadable(source));

  const trees = yield* Effect.forEach(names, read, {
    concurrency: 8,
  });

  return Array.prepend(Array.flatten(trees), plainPlace(source, at, FOLDER_STATE));
});

/**
 * Reads what a path holds that is packed at the given names from the archive's top, never following a link: `tar`
 * packs a link as a link. Refused is what `tar` would leave out with no more than a warning, or what would be no file
 * where it is unpacked.
 */
export const readPackedTree = Effect.fnUntraced(function* (source: string, at: readonly string[]): Effect.fn.Return<PackedTree, ReleaseFileRefused, FileSystem.FileSystem | Path.Path> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* packableName(source, path.basename(source));

  const info = yield* fileSystem.lstat(source).pipe(unreadable(source));

  return yield* Match.value(info.type).pipe(
    Match.when('Directory', () => {
      return readFolder(source, at, (name) => {
        return readPackedTree(path.join(source, name), Array.append(at, name));
      });
    }),
    Match.when('SymbolicLink', () => {
      return readLinkPlace(source, at);
    }),
    Match.when('File', () => {
      return Effect.succeed(Array.of(plainPlace(source, at, fileState(info))));
    }),
    Match.orElse(() => {
      return Effect.fail(
        ReleaseFileRefused.make({
          fix: 'Delete it, or have the build leave it out, then run release-kit again.',
          message: `${source} cannot be packed: it is neither a file, a folder nor a link.`,
        }),
      );
    }),
  );
});

/**
 * Whether a tree holds a file or a link, not only folders.
 */
export const holdsFile = (tree: PackedTree) => {
  return Array.some(tree, ({ state }) => {
    return state !== FOLDER_STATE;
  });
};

/**
 * The path of a place that is in only one of two readings of a tree, or in another state in the second; none where
 * nothing changed between them.
 */
export const changedPlace = (before: PackedTree, after: PackedTree) => {
  const states = HashMap.fromIterable(
    Array.map(before, ({ source, state }) => {
      return Tuple.make(source, state);
    }),
  );

  const changed = Array.findFirst(after, ({ source, state }) => {
    return !Option.contains(HashMap.get(states, source), state);
  });

  const left = HashMap.fromIterable(
    Array.map(after, ({ source, state }) => {
      return Tuple.make(source, state);
    }),
  );

  return Option.orElse(changed, () => {
    return Array.findFirst(before, ({ source }) => {
      return !HashMap.has(left, source);
    });
  }).pipe(
    Option.map(({ source }) => {
      return source;
    }),
  );
};
