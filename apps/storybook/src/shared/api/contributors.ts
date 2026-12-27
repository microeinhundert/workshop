import { repositoryAt } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Path } from 'effect';

/**
 * The configuration by which a workspace takes part.
 */
const CONFIGURATION = '.storybook/main.ts';

/**
 * The folders of the workspaces whose stories the one Storybook shows, sorted: every workspace of the repository with a
 * Storybook configuration of its own, but the one at `host`, which shows them.
 */
export const contributorFolders = Effect.fn('contributorFolders')(function* (root: string, host: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { workspaces } = yield* repositoryAt(root);

  const folders = Array.map(workspaces, ({ directory }) => {
    return directory;
  });

  const others = Array.filter(folders, (folder) => {
    return folder !== host;
  });

  return yield* Effect.filter(
    others,
    (folder) => {
      return fileSystem.exists(path.join(folder, CONFIGURATION));
    },
    {
      concurrency: 1,
    },
  );
});
