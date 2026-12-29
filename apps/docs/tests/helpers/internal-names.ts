import { workspaceRoot, workspacesAt } from '@microeinhundert/workspaces';
import { Array, Effect, Result } from 'effect';

import { internalMentions } from '#src/shared/model/internal-names.ts';
import { problemsInTextFiles } from '#tests/helpers/text-files.ts';

/**
 * The names of the repository's workspaces other than the published package: what a docs site of that package must
 * not name, and the folders of all its workspaces, which tell a real path of the repository from an example path. They
 * are read from the manifests of the repository the given folder lies in, never listed here.
 */
const internalWorkspaces = Effect.fn('internalWorkspaces')(function* (publishedPackage: string, from: string) {
  const root = yield* workspaceRoot(from);
  const workspaces = yield* workspacesAt(root);

  return {
    folders: Array.map(workspaces, (workspace) => {
      return workspace.folder;
    }),
    names: Array.filterMap(workspaces, (workspace) => {
      if (workspace.name === publishedPackage) {
        return Result.failVoid;
      }

      return Result.succeed(workspace.name);
    }),
  };
});

/**
 * Every internal package and real monorepo path (an example path no workspace has is none) the text
 * files below the given folders name, one problem for each, with its file: a docs site of the published
 * package (its pages, the examples they embed, the pages generated from the kit) names neither. A folder
 * is read as given: the internal-names suites resolve theirs from their own file, not from the working
 * directory. The internal packages are those of the repository `from` lies in, this module's by default.
 */
export const internalMentionsIn = Effect.fn('internalMentionsIn')(function* (publishedPackage: string, folders: readonly string[], from: string = import.meta.dirname) {
  const internal = yield* internalWorkspaces(publishedPackage, from);

  return yield* problemsInTextFiles(folders, (text) => {
    return internalMentions(text, internal.names, internal.folders);
  });
});
