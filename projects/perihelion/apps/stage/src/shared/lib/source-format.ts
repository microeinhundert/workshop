import { Array, Console, Effect, FileSystem, Option, Path, pipe, Result, String } from 'effect';

import { formatSource } from '#src/shared/api/clang-format.ts';
import { SourcesUnformatted, SourceTokensChanged } from '#src/shared/model/format-failures.ts';
import { hlslChange } from '#src/shared/model/hlsl-change.ts';
import { isShader } from '#src/shared/model/hlsl-texts.ts';
import { withoutVeils, withVeiledAttributes } from '#src/shared/model/shader-attributes.ts';
import { languageOf } from '#src/shared/model/source-language.ts';

/**
 * The folders of the files clang-format lays out: the shaders, and the C++ sources and headers with the C# build rules.
 */
const FORMATTED_FOLDERS = ['Shaders', 'Source'];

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
  return Option.isSome(languageOf(file));
};

/**
 * Whether clang-format would change a file.
 */
const isUnformatted = (source: SourceLayout) => {
  return source.formatted !== source.text;
};

/**
 * The project's style for its shaders: that of the C++, but for the includes, which the compiler reads in their order
 * and which stay in it.
 */
const shaderStyle = (style: string) => {
  return String.replace(style, /^SortIncludes: .*$/mu, 'SortIncludes: Never');
};

/**
 * A file's text as clang-format lays it out. It reads a shader as C++, which holds but for the attributes in square
 * brackets, so those stand behind a veil meanwhile.
 */
const laidOutText = (file: string, text: string, style: string) => {
  if (!isShader(file)) {
    return formatSource(text, file, style);
  }

  return Effect.map(formatSource(withVeiledAttributes(file, text), file, shaderStyle(style)), withoutVeils);
};

/**
 * A file with its text as clang-format lays it out. Fails with `SourceTokensChanged` where that would change anything
 * but the white space of its HLSL, a shader's or a text's in the C++: no compiler of this workspace reads HLSL, so
 * nothing else would tell.
 */
const sourceLayout = Effect.fnUntraced(function* (file: string, text: string, style: string) {
  const formatted = yield* laidOutText(file, text, style);
  const change = hlslChange(file, text, formatted);

  if (Option.isSome(change)) {
    const { from, line, to } = change.value;

    return yield* SourceTokensChanged.make({
      file,
      line,
      message: `${file}:${line}: laying out this HLSL would change it, \`${from}\` to \`${to}\`, so no file is written. clang-format reads HLSL as C++ and may only move white space in it: write the statement another way, or take the option that rewrites it out of .clang-format.`,
    });
  }

  const source: SourceLayout = {
    file,
    formatted,
    text,
  };

  return source;
});

/**
 * The files clang-format lays out in a folder of the project, relative to the project, none in one that is not there.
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
      if (!isFormattedFile(entry)) {
        return Result.failVoid;
      }

      return Result.succeed(path.join(folder, entry));
    });
  });
};

/**
 * Every shader below the project's `Shaders/`, and every C++ and C# file below its `Source/`, that clang-format would
 * change, in the layout of the project's `.clang-format`, sorted by path.
 */
const unformattedSources = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const style = yield* fileSystem.readFileString(path.join(root, '.clang-format'));

  const found = yield* Effect.forEach(FORMATTED_FOLDERS, filesIn(root), {
    concurrency: 1,
  });

  const files = pipe(Array.flatten(found), Array.sort(String.Order));

  const sources = yield* Effect.forEach(
    files,
    (file) => {
      return Effect.flatMap(fileSystem.readFileString(path.join(root, file)), (text) => {
        return sourceLayout(file, text, style);
      });
    },
    {
      concurrency: 1,
    },
  );

  return Array.filter(sources, isUnformatted);
});

/**
 * Fails with `SourcesUnformatted`, which lists them, where clang-format would change a shader or a C++ or C# file of
 * the project, and with `SourceTokensChanged` where it would change what the HLSL of one says.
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
 * Lays out every shader and every C++ and C# file of the project as clang-format does, and prints each file it changed.
 * Fails with `SourceTokensChanged`, before it writes any, where that would change what the HLSL of one says.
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
