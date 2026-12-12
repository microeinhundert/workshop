import { workspaceRoot, workspacesAt } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Path, pipe, Result, String } from 'effect';

import { internalMentions } from '#src/shared/model/internal-names.ts';

/**
 * The files of a docs folder that hold text a reader sees: the pages, written or built, the examples they embed, and
 * the metadata of the sidebar.
 */
const READ_EXTENSIONS = ['.html', '.md', '.mdx', '.ts', '.tsx', '.json', '.jsonc', '.sh'];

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
 * The text files below a folder, as paths that start with it, in order.
 */
const textFiles = Effect.fn('textFiles')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const names = yield* fileSystem.readDirectory(folder, {
    recursive: true,
  });

  const texts = Array.filter(names, (name) => {
    return Array.some(READ_EXTENSIONS, (extension) => {
      return pipe(name, String.endsWith(extension));
    });
  });

  return pipe(
    texts,
    Array.sort(String.Order),
    Array.map((name) => {
      return path.join(folder, name);
    }),
  );
});

/**
 * Every internal package and real monorepo path (an example path no workspace has is none) the text files below the
 * given folders name, one problem for each, with its file: a docs site of the published package (its pages, the
 * examples they embed, the pages generated from the kit) names neither. A folder is read as given: the internal-names
 * suites resolve theirs from their own file, not from the working directory. The internal packages are those of the
 * repository `from` lies in, this module's by default.
 */
export const internalMentionsIn = Effect.fn('internalMentionsIn')(function* (publishedPackage: string, folders: readonly string[], from: string = import.meta.dirname) {
  const fileSystem = yield* FileSystem.FileSystem;
  const internal = yield* internalWorkspaces(publishedPackage, from);

  const found = yield* Effect.forEach(folders, textFiles, {
    concurrency: 1,
  });

  const problems = yield* Effect.forEach(
    Array.flatten(found),
    Effect.fnUntraced(function* (file: string) {
      const text = yield* fileSystem.readFileString(file);

      return Array.map(internalMentions(text, internal.names, internal.folders), (mention) => {
        return `${file}: ${mention}`;
      });
    }),
    {
      concurrency: 1,
    },
  );

  return Array.flatten(problems);
});
