import { workspaceRoot } from '@microeinhundert/workspaces';
import { Effect, Path } from 'effect';

/**
 * The folders the pictures come from and go to.
 */
export const projectFolders = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = yield* workspaceRoot('.');
  const project = path.join(root, 'projects/perihelion');
  const stage = path.join(project, 'apps/stage');

  return {
    captures: path.join(stage, 'Saved/Agent'),
    examples: path.join(project, 'apps/docs/examples'),
    ledger: path.join(project, 'packages/docs-pictures/taken.json'),
    pictures: path.join(project, 'apps/docs/src/shared/assets/captures'),
    stage,
  };
});

/**
 * The folders the pictures come from and go to.
 */
export type ProjectFolders = Effect.Success<typeof projectFolders>;
