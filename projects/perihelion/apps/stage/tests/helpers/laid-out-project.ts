import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { packageRoot } from '@microeinhundert/workspaces';
import { Effect, FileSystem, Path, String } from 'effect';

/**
 * A temporary project with this workspace's `.clang-format` and the given files, and with a further setting in the
 * style of the C++ where one is given.
 */
export const projectWith = Effect.fnUntraced(function* (sources: FileTree, setting = '') {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const workspace = yield* packageRoot(import.meta.dirname);
  const style = yield* fileSystem.readFileString(path.join(workspace, '.clang-format'));

  return yield* temporaryDirectory({
    '.clang-format': String.replace(style, 'Language: Cpp\n', `Language: Cpp\n${setting}`),
    ...sources,
  });
});
