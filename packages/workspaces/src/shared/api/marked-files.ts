import { filesBelow } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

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
 * How many files are read at once.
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
  const files = yield* filesBelow(folder, isSearched);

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
