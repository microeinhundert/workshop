import { Array, Duration, Effect, FileSystem, Path, pipe, String } from 'effect';

import { runTool } from '#src/shared/api/tool-run.ts';

/**
 * How long `git ls-files` of one package may take: it reads the index and the folder, which takes a moment.
 */
const LISTING_DEADLINE = Duration.minutes(1);

/**
 * How many files are copied at once.
 */
const COPY_CONCURRENCY = 16;

/**
 * The files of a package directory that Git tracks or would track: tracked, and untracked but not ignored, relative
 * to the directory; a tracked file deleted from the working tree is left out.
 */
const packageFiles = Effect.fnUntraced(function* (source: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const listing = yield* runTool({
    args: ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    cwd: source,
    deadline: LISTING_DEADLINE,
    tool: 'git',
  });

  const files = pipe(listing, String.split('\0'), Array.filter(String.isNonEmpty), Array.dedupe);

  return yield* Effect.filter(
    files,
    (file) => {
      return fileSystem.exists(path.join(source, file));
    },
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * Copies one file of a package to the same relative path below the target, creating its folders.
 */
const copyFile = Effect.fnUntraced(function* (source: string, target: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const destination = path.join(target, file);

  yield* fileSystem.makeDirectory(path.dirname(destination), {
    recursive: true,
  });

  yield* fileSystem.copyFile(path.join(source, file), destination);
});

/**
 * Copies the tracked and the untracked, not ignored files of the package directory `source` into `target`, so build
 * output, installed packages and local secrets stay behind.
 */
export const copyPackage = Effect.fn('copyPackage')(function* (source: string, target: string) {
  const files = yield* packageFiles(source);

  yield* Effect.forEach(
    files,
    (file) => {
      return copyFile(source, target, file);
    },
    {
      concurrency: COPY_CONCURRENCY,
      discard: true,
    },
  );
});
