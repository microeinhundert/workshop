import { repositoryRoot } from '@microeinhundert/workspaces';
import { Effect, FileSystem, Path } from 'effect';

/**
 * The folder of the stage itself, the Unreal project this command line runs on, for the
 * cases that hold what the code says of it against what it says itself.
 */
export const stageWorkspace = Effect.gen(function* () {
  const path = yield* Path.Path;
  const repository = yield* repositoryRoot(import.meta.dirname);

  return path.join(repository, 'projects/perihelion/apps/stage');
});

/**
 * The text of a file of the stage, by its path in the stage's folder.
 */
export const stageFile = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const workspace = yield* stageWorkspace;

  return yield* fileSystem.readFileString(path.join(workspace, file));
});
