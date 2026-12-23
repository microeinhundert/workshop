import { Effect, FileSystem, Path, String } from 'effect';

import { stageSources } from '#src/shared/lib/named-sources.ts';
import { type FileText, fileText } from '#src/shared/model/file-text.ts';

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
 * Reads every C++, C# and HLSL file of the stage, sorted by path; fails as {@link stageSources} does.
 */
export const readSources = Effect.fn('readSources')(function* (root: string) {
  const files = yield* stageSources(root);

  return yield* Effect.forEach(files, readSource(root), {
    concurrency: 1,
  });
});
