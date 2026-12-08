import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Effect, Path } from 'effect';

/**
 * The absolute path of a file of the repository release-kit is developed in, from the repository root.
 */
export const repositoryFile = Effect.fnUntraced(function* (relative: string) {
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);

  return path.join(root, relative);
});
