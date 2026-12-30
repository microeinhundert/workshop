import { workspaceRoot } from '@microeinhundert/workspaces';
import { Effect, Path } from 'effect';

/**
 * Where the repository is, and the folder of this package, whose
 * own `.storybook/` shows the stories of every contributor of it.
 */
export const storybookPlaces = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);

  return {
    host: path.resolve(import.meta.dirname, '..', '..', '..'),
    root,
  };
});
