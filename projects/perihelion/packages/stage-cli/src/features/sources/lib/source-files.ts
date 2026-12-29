import { Array, Effect, FileSystem, Path, String } from 'effect';

import { sourcesAmong, stageSources } from '#src/features/sources/lib/named-sources.ts';
import { type FileText, fileText } from '#src/features/sources/model/file-text.ts';

/**
 * A source file of the stage, relative to its folder, with what it holds and where it stands.
 */
export interface SourceFile {
  readonly file: string;
  readonly held: FileText;
  readonly place: string;
}

/**
 * Reads a source file of the stage.
 */
export const readSource = (root: string) => {
  return Effect.fnUntraced(function* (file: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const place = path.join(root, file);
    const bytes = yield* fileSystem.readFile(place);

    const source: SourceFile = {
      file,
      held: fileText(bytes),
      place,
    };

    return source;
  });
};

/**
 * Writes a source file with another text, after the byte order mark it opens with where it has one. Only for a file
 * whose text is faithful to its bytes ({@link FileText}): of any other, this would change bytes the text does not show.
 */
export const writeSource = Effect.fnUntraced(function* ({ held, place }: SourceFile, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.writeFileString(place, String.concat(held.mark, text));
});

/**
 * Reads the C++, C# and HLSL files of the stage, sorted by path: every one, failing as {@link stageSources} does, or
 * where names are given those alone that are among them ({@link sourcesAmong}).
 */
export const readSources = Effect.fn('readSources')(function* (root: string, names: readonly string[] = []) {
  const files = yield* Array.isReadonlyArrayEmpty(names) ? stageSources(root) : sourcesAmong(root, names);

  return yield* Effect.forEach(files, readSource(root), {
    concurrency: 1,
  });
});
