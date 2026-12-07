import { Array, Effect, FileSystem, Function, Option, Order, Path, pipe, String } from 'effect';

/**
 * Where the build lists the files it wrote into `dist/`, relative to the package, beside the bundle: one path per line,
 * relative to `dist/`, in path order, the list itself left out.
 */
export const BUILD_FILES_FILE = 'dist/files.txt';

/**
 * The folder the bin's Node compile cache fills at run time (`src/app/bin.ts`), beside the chunks: no build writes it,
 * and the next build clears it, so it is not among the files the build lists nor a sign of another build.
 */
const COMPILE_CACHE_FOLDER = '.compile-cache';

/**
 * The files below a folder, relative to it, in path order, the build's own list and the compile cache left out.
 */
const filesBelow = Effect.fn('filesBelow')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.readDirectory(folder, {
    recursive: true,
  });

  const built = Array.filter(entries, (entry) => {
    return entry !== path.basename(BUILD_FILES_FILE) && !pipe(entry, String.startsWith(`${COMPILE_CACHE_FOLDER}/`));
  });

  const files = yield* Effect.filter(
    built,
    Effect.fnUntraced(function* (entry) {
      const found = yield* fileSystem.stat(path.join(folder, entry));

      return found.type === 'File';
    }),
  );

  return Array.sort(files, Order.String);
});

/**
 * Writes the list of the files the build wrote into the given folder (the last step of `npm run build`, after every
 * other file is there), so that a `dist/` holding a file of another build can be told from the build's own: turbo
 * restores a cached `dist/` into the folder that is there without removing what it holds.
 */
export const writeBuildFiles = Effect.fn('writeBuildFiles')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = yield* filesBelow(folder);

  yield* fileSystem.writeFileString(path.join(folder, path.basename(BUILD_FILES_FILE)), pipe(files, Array.join('\n'), String.concat('\n')));
});

/**
 * What the build lists of the bundle of the package at `root`, or nothing when it listed none.
 */
const listedFiles = Effect.fn('listedFiles')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const text = yield* fileSystem.readFileString(path.join(root, BUILD_FILES_FILE)).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

  return Option.map(text, (listed) => {
    return Array.filter(String.split(listed, '\n'), String.isNonEmpty);
  });
});

/**
 * How `dist/` departs from the build's list of its files: a file in it the list lacks (`foreign`, one of another build),
 * a listed file that is not there (`missing`), or no list at all (`missing-list`).
 */
export interface BuildFilesDeparture {
  readonly file: string;
  readonly kind: 'foreign' | 'missing' | 'missing-list';
}

/**
 * The departures between the files present and the files listed: those present but unlisted, then those listed but gone.
 */
const departures = (present: readonly string[], listed: readonly string[]): readonly BuildFilesDeparture[] => {
  return [
    ...Array.map(Array.difference(present, listed), (file): BuildFilesDeparture => {
      return {
        file,
        kind: 'foreign',
      };
    }),
    ...Array.map(Array.difference(listed, present), (file): BuildFilesDeparture => {
      return {
        file,
        kind: 'missing',
      };
    }),
  ];
};

/**
 * Where `dist/` of the package at `root` departs from the build's list of its files: nothing, or the first departure in
 * path order (`BuildFilesDeparture`). Run only where `dist/` exists.
 */
export const buildFilesProblem = Effect.fn('buildFilesProblem')(function* (root: string) {
  const path = yield* Path.Path;
  const listed = yield* listedFiles(root);

  if (Option.isNone(listed)) {
    const unlisted: BuildFilesDeparture = {
      file: BUILD_FILES_FILE,
      kind: 'missing-list',
    };

    return Option.some(unlisted);
  }

  const present = yield* filesBelow(path.join(root, 'dist'));

  return pipe(
    departures(present, listed.value),
    Array.sortWith((departure) => {
      return departure.file;
    }, Order.String),
    Array.head,
  );
});
