import { Effect, FileSystem, Path } from 'effect';

/**
 * The text of a file of the format's package, by its path from the package's folder.
 */
export const formatText = Effect.fnUntraced(function* (...parts: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', '..', 'score', ...parts));
});

/**
 * The text of an example of the format, by its file's name.
 */
export const exampleText = (name: string) => {
  return formatText('examples', name);
};
