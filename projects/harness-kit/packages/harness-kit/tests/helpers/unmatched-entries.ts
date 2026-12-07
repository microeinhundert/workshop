import { Array, Effect, FileSystem, Path } from 'effect';

/**
 * The characters that make a path entry a glob rather than the path of one file.
 */
const GLOB_CHARACTERS = /[*?[\]{}\\]/u;

/**
 * The entries of a configuration that name a path outright (no glob character) and match nothing below `root`: a file
 * or folder that was renamed or deleted leaves such an entry watching nothing, and no other gate notices. Globs are
 * left alone, since one may match nothing yet.
 */
export const unmatchedLiteralEntries = Effect.fn('unmatchedLiteralEntries')(function* (root: string, entries: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const literals = Array.filter(entries, (entry) => {
    return !GLOB_CHARACTERS.test(entry);
  });

  return yield* Effect.filter(literals, (entry) => {
    return Effect.map(fileSystem.exists(path.join(root, entry)), (found) => {
      return !found;
    });
  });
});

/**
 * What a failure says of entries that match no file: each named, and that a guarded configuration file lists them.
 */
export const unmatchedEntriesMessage = (entries: readonly string[]) => {
  return `these entries of the configuration are not globs and match no file in the repository, so what they watch is gone (a renamed or deleted file?); a person fixes them in the guarded \`harness.config.ts\` and runs \`harness-kit settings sync\`: ${Array.join(entries, ', ')}`;
};
