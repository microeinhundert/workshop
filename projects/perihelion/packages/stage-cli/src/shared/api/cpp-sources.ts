import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

/**
 * How many sources are read at once.
 */
const FILES_AT_ONCE = 16;

/**
 * The text of every C++ source below a folder, in the order of their paths, for what the C++ registers with a macro (a
 * step of the Generator, a global shader): that stands in a source, so the headers are not read. Fails with the
 * platform's error where the folder or a source cannot be read.
 */
export const cppSourcesIn = Effect.fn('cppSourcesIn')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.readDirectory(folder, {
    recursive: true,
  });

  const files = pipe(entries, Array.filter(String.endsWith('.cpp')), Array.sort(String.Order));

  return yield* Effect.forEach(
    files,
    (file) => {
      return fileSystem.readFileString(path.join(folder, file));
    },
    {
      concurrency: FILES_AT_ONCE,
    },
  );
});
