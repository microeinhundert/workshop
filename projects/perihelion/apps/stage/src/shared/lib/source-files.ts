import { Array, Effect, FileSystem, Option, Path, pipe, Result, String } from 'effect';

import { languageOf } from '#src/shared/model/source-language.ts';

/**
 * The folders of the stage's own sources: the shaders, and the C++ sources and headers with the C# build rules.
 */
const SOURCE_FOLDERS = ['Shaders', 'Source'];

/**
 * The sources in a folder of the project, relative to the project, none in one that is not there.
 */
const filesIn = (root: string) => {
  return Effect.fnUntraced(function* (folder: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const place = path.join(root, folder);

    if (!(yield* fileSystem.exists(place))) {
      return [];
    }

    const entries = yield* fileSystem.readDirectory(place, {
      recursive: true,
    });

    return Array.filterMap(entries, (entry) => {
      if (Option.isNone(languageOf(entry))) {
        return Result.failVoid;
      }

      return Result.succeed(path.join(folder, entry));
    });
  });
};

/**
 * A source file, relative to the project, with its text.
 */
export interface SourceFile {
  readonly file: string;
  readonly text: string;
}

/**
 * The shaders below the project's `Shaders/` and the C++ and C# files below its `Source/`, sorted by path.
 */
export const sourceFiles = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const found = yield* Effect.forEach(SOURCE_FOLDERS, filesIn(root), {
    concurrency: 1,
  });

  const files = pipe(Array.flatten(found), Array.sort(String.Order));

  return yield* Effect.forEach(
    files,
    (file) => {
      return Effect.map(fileSystem.readFileString(path.join(root, file)), (text): SourceFile => {
        return {
          file,
          text,
        };
      });
    },
    {
      concurrency: 1,
    },
  );
});
