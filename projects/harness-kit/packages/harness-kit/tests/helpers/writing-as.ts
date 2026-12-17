import { Effect, FileSystem } from 'effect';

/**
 * The platform file system, except that writing a file is the given effect.
 */
export const writingAs = Effect.fnUntraced(function* (writing: FileSystem.FileSystem['writeFileString']) {
  const fileSystem = yield* FileSystem.FileSystem;

  const replaced: FileSystem.FileSystem = {
    ...fileSystem,
    writeFileString: writing,
  };

  return replaced;
});
