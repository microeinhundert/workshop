import { Array, Effect, FileSystem, Match, Path, pipe, String } from 'effect';
import type { PlatformError } from 'effect/PlatformError';

import { carriesMarker, isMarkerName } from '#src/shared/model/marker.ts';
import { MarkerNameInvalid } from '#src/shared/model/workspaces-failures.ts';

/**
 * What a search for marked files takes: the folder it searches, and the marker's name (`node-only` for a line that
 * starts `// @node-only`).
 */
interface MarkedFilesOptions {
  readonly folder: string;
  readonly marker: string;
}

/**
 * How many entries of a folder are read at once.
 */
const READS_AT_ONCE = 32;

/**
 * The folder of installed packages, which the search does not enter.
 */
const INSTALLED = 'node_modules';

/**
 * Whether the search looks at an entry of a folder: not at installed packages, and not at a hidden file or folder.
 */
const isSearched = (name: string) => {
  return name !== INSTALLED && !pipe(name, String.startsWith('.'));
};

/**
 * The type of an entry of a folder as the listing gives it, which is the entry's own, a symbolic link being a link and
 * neither the file nor the folder it names; where the listing cannot tell (`Unknown`), the entry's own type from one
 * `lstat`.
 */
const typeOf = Effect.fnUntraced(function* (entry: string, listedType: FileSystem.File.Type) {
  if (listedType !== 'Unknown') {
    return listedType;
  }

  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* fileSystem.lstat(entry);

  return info.type;
});

/**
 * The files below a folder, by their path from it with `/` between its parts, whatever the platform.
 */
const filesBelow = Effect.fnUntraced(function* (folder: string, below: readonly string[]): Effect.fn.Return<readonly string[], PlatformError, FileSystem.FileSystem | Path.Path> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const entries = yield* fileSystem.readDirectoryEntries(path.join(folder, ...below));

  const searched = Array.filter(entries, ({ name }) => {
    return isSearched(name);
  });

  const found = yield* Effect.forEach(
    searched,
    Effect.fnUntraced(function* ({ name, type: listedType }) {
      const entry = [...below, name];
      const type = yield* typeOf(path.join(folder, ...entry), listedType);

      // The type is the entry's own, so a symbolic link is neither a folder nor a file and is passed over.
      return yield* Match.value(type).pipe(
        Match.when('Directory', () => {
          return filesBelow(folder, entry);
        }),
        Match.when('File', () => {
          return Effect.succeed([Array.join(entry, '/')]);
        }),
        Match.orElse(() => {
          return Effect.succeed([]);
        }),
      );
    }),
    {
      concurrency: READS_AT_ONCE,
    },
  );

  return Array.flatten(found);
});

/**
 * The files below a folder that carry a marker: a line that starts `// @<marker>` (`// @node-only: <why>`). A module
 * says what it is in its own text, and a reader maps the marker back to the paths, so no list of paths is kept beside
 * the files. The paths are relative to the folder, with `/` between their parts, in alphabetical order.
 *
 * Every file below the folder is read, but those of `node_modules` and of hidden folders, and no symbolic link is
 * followed, so the search stays in the folder and a link to nothing does not fail it; the folder is a package's
 * source rather than a whole repository. Fails with `MarkerNameInvalid` for a marker that is no name, and with the
 * platform's error where the folder or a file cannot be read.
 */
export const markedFiles = Effect.fn('markedFiles')(function* ({ folder, marker }: MarkedFilesOptions) {
  if (!isMarkerName(marker)) {
    return yield* MarkerNameInvalid.make({
      marker,
      message: `The marker \`${marker}\` is not a name: write lower-case words joined by hyphens, such as \`node-only\`.`,
    });
  }

  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = yield* filesBelow(folder, []);

  const marked = yield* Effect.filter(
    files,
    Effect.fnUntraced(function* (file: string) {
      const text = yield* fileSystem.readFileString(path.join(folder, file));

      return carriesMarker(text, marker);
    }),
    {
      concurrency: READS_AT_ONCE,
    },
  );

  return Array.sort(marked, String.Order);
});
