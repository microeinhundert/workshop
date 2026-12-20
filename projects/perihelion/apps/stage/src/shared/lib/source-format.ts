import { Array, Console, Effect, FileSystem, Path, pipe, String } from 'effect';

import { formatSource } from '#src/shared/api/clang-format.ts';
import { SourcesUnformatted } from '#src/shared/model/stage-failures.ts';

/**
 * The endings of the files clang-format lays out: the C++ sources and headers and the C# build rules. The shader files
 * (`.ush`, `.usf`) are HLSL, which clang-format does not parse, and keep their layout by hand.
 */
const FORMATTED_ENDINGS = ['.cpp', '.h', '.cs'];

/**
 * A source file, relative to the project, with its text and the text clang-format lays it out as.
 */
interface SourceLayout {
  readonly file: string;
  readonly formatted: string;
  readonly text: string;
}

/**
 * Whether a file is one clang-format lays out.
 */
const isFormattedFile = (file: string) => {
  return Array.some(FORMATTED_ENDINGS, (ending) => {
    return String.endsWith(file, ending);
  });
};

/**
 * Whether clang-format would change a file.
 */
const isUnformatted = (source: SourceLayout) => {
  return source.formatted !== source.text;
};

/**
 * Every C++ and C# file below the project's `Source/` that clang-format would change, in the layout of the project's
 * `.clang-format`, sorted by path.
 */
const unformattedSources = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const style = yield* fileSystem.readFileString(path.join(root, '.clang-format'));

  const entries = yield* fileSystem.readDirectory(path.join(root, 'Source'), {
    recursive: true,
  });

  const files = pipe(entries, Array.filter(isFormattedFile), Array.sort(String.Order));

  const sources = yield* Effect.forEach(
    files,
    (entry) => {
      return Effect.gen(function* () {
        const file = path.join('Source', entry);
        const text = yield* fileSystem.readFileString(path.join(root, file));
        const formatted = yield* formatSource(text, file, style);

        const source: SourceLayout = {
          file,
          formatted,
          text,
        };

        return source;
      });
    },
    {
      concurrency: 1,
    },
  );

  return Array.filter(sources, isUnformatted);
});

/**
 * Fails with `SourcesUnformatted`, which lists them, where clang-format would change a C++ or C# file of the project.
 */
export const checkSources = Effect.fn('checkSources')(function* (root: string) {
  const unformatted = yield* unformattedSources(root);

  if (Array.isReadonlyArrayNonEmpty(unformatted)) {
    const files = Array.map(unformatted, ({ file }) => {
      return file;
    });

    return yield* SourcesUnformatted.make({
      files,
      message: `clang-format would change ${Array.join(files, ', ')}: run \`npm run fmt\`.`,
    });
  }
});

/**
 * Lays out every C++ and C# file of the project as clang-format does, and prints each file it changed.
 */
export const writeSources = Effect.fn('writeSources')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const unformatted = yield* unformattedSources(root);

  yield* Effect.forEach(
    unformatted,
    ({ file, formatted }) => {
      return Effect.andThen(fileSystem.writeFileString(path.join(root, file), formatted), Console.log(`formatted ${file}`));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
