import { Array, Console, Effect, FileSystem, flow, Option, Path } from 'effect';

import { formatSource } from '#src/features/source-format/api/clang-format.ts';
import { SourcePlaceholderHeld, SourcesUnformatted, SourceTokensChanged, SourceUndecodable } from '#src/features/source-format/model/format-failures.ts';
import { hlslChange } from '#src/features/source-format/model/hlsl-change.ts';
import { withoutAttributeVeils, withVeiledAttributes } from '#src/features/source-format/model/shader-attributes.ts';
import { withoutIncludeVeils, withVeiledIncludes } from '#src/features/source-format/model/shader-includes.ts';
import { readSources, type SourceFile, writeSource } from '#src/features/sources/lib/source-files.ts';
import { hlslTexts, isShader, lineIn, placeholdersIn } from '#src/features/sources/model/hlsl-texts.ts';

/**
 * A source file with the text clang-format lays it out as.
 */
interface SourceLayout extends SourceFile {
  readonly formatted: string;
}

/**
 * Whether clang-format would change a file.
 */
const isUnformatted = ({ formatted, held }: SourceLayout) => {
  return formatted !== held.text;
};

/**
 * A file's text as clang-format lays it out. It reads a shader as C++, which holds but for the attributes in square
 * brackets, and sorts includes, which holds but for a shader's and those of shaders, so both are veiled meanwhile.
 */
const laidOutText = ({ file, held }: SourceFile, style: string) => {
  const veiled = withVeiledIncludes(file, held.text);

  if (!isShader(file)) {
    return Effect.map(formatSource(veiled, file, style), withoutIncludeVeils);
  }

  return Effect.map(formatSource(withVeiledAttributes(file, veiled), file, style), flow(withoutAttributeVeils, withoutIncludeVeils));
};

/**
 * Fails with `SourcePlaceholderHeld` where an HLSL text of a file that clang-format lays out holds a placeholder:
 * taken apart, it is the remainder its tokens say, so {@link refuseTokenChange} would not tell.
 */
const refusePlaceholder = Effect.fnUntraced(function* ({ file, held }: SourceFile) {
  const laidOut = Array.filter(hlslTexts(file, held.text), ({ kind }) => {
    return kind === 'raw';
  });

  const printed = Array.flatMap(laidOut, (text) => {
    return Array.map(placeholdersIn(text), ({ text: placeholder, token }) => {
      return {
        line: lineIn(text, token),
        placeholder,
      };
    });
  });

  if (Array.isReadonlyArrayNonEmpty(printed)) {
    const { line, placeholder } = Array.headNonEmpty(printed);

    return yield* SourcePlaceholderHeld.make({
      file,
      line,
      message: `${file}:${line}: \`${placeholder}\` in HLSL that is laid out, which clang-format reads as a remainder and takes apart, so no file is written: hand the number to the expression as an input.`,
    });
  }
});

/**
 * Fails with `SourceUndecodable` where laying a file out would change bytes of it that its text does not hold.
 */
const refuseUndecodable = Effect.fnUntraced(function* (layout: SourceLayout) {
  const { file, held } = layout;

  if (isUnformatted(layout) && !held.isFaithful) {
    return yield* SourceUndecodable.make({
      file,
      message: `${file} is not UTF-8, so laying it out would change its other bytes, and no file is written: save it as UTF-8.`,
    });
  }
});

/**
 * Fails with `SourceTokensChanged` where laying a file out would change anything but the white space of its HLSL, a
 * shader's or a text's in the C++: no compiler of this workspace reads HLSL, so nothing else would tell.
 */
const refuseTokenChange = Effect.fnUntraced(function* ({ file, formatted, held }: SourceLayout) {
  const change = hlslChange(file, held.text, formatted);

  if (Option.isSome(change)) {
    const { from, line, to } = change.value;

    return yield* SourceTokensChanged.make({
      file,
      line,
      message: `${file}:${line}: laying out this HLSL would change it, \`${from}\` to \`${to}\`, so no file is written. clang-format reads HLSL as C++ and may only move white space in it: write the statement another way, or take the option that rewrites it out of .clang-format.`,
    });
  }
});

/**
 * A file with its text as clang-format lays it out. Fails where that would change more of the file than its layout.
 */
const sourceLayout = (style: string) => {
  return Effect.fnUntraced(function* (source: SourceFile) {
    yield* refusePlaceholder(source);

    const layout: SourceLayout = {
      ...source,
      formatted: yield* laidOutText(source, style),
    };

    yield* refuseUndecodable(layout);
    yield* refuseTokenChange(layout);

    return layout;
  });
};

/**
 * The shaders and the C++ and C# files of the project, or of these the named ones, that clang-format would change, in
 * the layout of the project's `.clang-format`, sorted by path.
 */
const unformattedSources = Effect.fnUntraced(function* (root: string, names: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const style = yield* fileSystem.readFileString(path.join(root, '.clang-format'));
  const sources = yield* readSources(root, names);

  const layouts = yield* Effect.forEach(sources, sourceLayout(style), {
    concurrency: 1,
  });

  return Array.filter(layouts, isUnformatted);
});

/**
 * What to run about the files a check found not laid out: the format of the
 * whole workspace, or that of those files alone where the check was given names.
 */
const layoutCommand = (unformatted: readonly string[], names: readonly string[]) => {
  if (Array.isReadonlyArrayEmpty(names)) {
    return '`npm run fmt`';
  }

  return `\`npm run fmt:source -- ${Array.join(unformatted, ' ')}\` in the stage's folder`;
};

/**
 * Fails with `SourcesUnformatted`, which lists them, where clang-format would change a shader or a C++ or C# file of
 * the project, and as {@link writeSources} does where it would change more of one than its layout. Where names are
 * given, only the files among them are checked, and a name of no file of the project's source is passed over.
 */
export const checkSources = Effect.fn('checkSources')(function* (root: string, names: readonly string[] = []) {
  const unformatted = yield* unformattedSources(root, names);

  if (Array.isReadonlyArrayNonEmpty(unformatted)) {
    const files = Array.map(unformatted, ({ file }) => {
      return file;
    });

    return yield* SourcesUnformatted.make({
      files,
      message: `clang-format would change ${Array.join(files, ', ')}: run ${layoutCommand(files, names)}.`,
    });
  }
});

/**
 * Lays out every shader and every C++ and C# file of the project as clang-format does, and prints each
 * file it changed. Fails before it writes any where that would change more of a file than its layout:
 * with `SourceTokensChanged` where its HLSL would say something else, with `SourcePlaceholderHeld`
 * where its HLSL is to be printed, and with `SourceUndecodable` where it is not UTF-8. Where names are
 * given, only the files among them are read and written, as {@link checkSources} checks them.
 */
export const writeSources = Effect.fn('writeSources')(function* (root: string, names: readonly string[] = []) {
  const unformatted = yield* unformattedSources(root, names);

  yield* Effect.forEach(
    unformatted,
    (layout) => {
      return Effect.andThen(writeSource(layout, layout.formatted), Console.log(`formatted ${layout.file}`));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
