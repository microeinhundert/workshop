import { filesBelow } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Path, String } from 'effect';

import { BUILD_FILE_END, isBuildFile } from '#src/features/source-lint/model/lint-selection.ts';

/**
 * The folder the project's modules lie in, each with the build file that names the modules it is built on.
 */
const MODULES_FOLDER = 'Source';

/**
 * How many build files are read at once.
 */
const FILES_AT_ONCE = 16;

/**
 * The changed build files, among those given, of modules that another module of the project is built on, which takes
 * over their include paths and definitions: another build file names the module, between quotation marks as C# has it.
 */
export const sharedBuildFiles = Effect.fn('sharedBuildFiles')(function* (root: string, changed: readonly string[]) {
  if (Array.isReadonlyArrayEmpty(changed)) {
    return changed;
  }

  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(root, MODULES_FOLDER);
  const names = yield* filesBelow(folder);

  const texts = yield* Effect.forEach(
    Array.filter(names, isBuildFile),
    (name) => {
      return fileSystem.readFileString(path.join(folder, name));
    },
    {
      concurrency: FILES_AT_ONCE,
    },
  );

  return Array.filter(changed, (file) => {
    return Array.some(texts, String.includes(`"${path.basename(file, BUILD_FILE_END)}"`));
  });
});
