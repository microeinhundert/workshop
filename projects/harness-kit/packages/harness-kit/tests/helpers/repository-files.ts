import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Effect, FileSystem, Path } from 'effect';

/**
 * The absolute path of a file or folder of the repository the kit is developed in, from the repository root's path
 * (`harness.config.ts`, `.github/workflows`), found by lookup so the kit's folder can move.
 */
export const repositoryPath = Effect.fnUntraced(function* (relative: string) {
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);

  return path.join(root, relative);
});

/**
 * The text of a file of the repository the kit is developed in, from the repository root's path.
 */
export const repositoryText = Effect.fnUntraced(function* (relative: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* repositoryPath(relative);

  return yield* fileSystem.readFileString(file);
});
