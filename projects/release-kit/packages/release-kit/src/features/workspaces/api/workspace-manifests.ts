import { type ManifestFolderMissing, repositoryAt, repositoryRoot } from '@microeinhundert/workspaces';
import { Effect, Path, Predicate } from 'effect';

import { WorkspaceNotFound } from '#src/features/workspaces/model/workspace-failures.ts';

/**
 * The failure of a lookup that found no `package.json` in the folder it started from or above it within its checkout.
 */
const notFound = ({ from }: ManifestFolderMissing) => {
  return WorkspaceNotFound.make({
    fix: `Run release-kit in a repository whose root holds a \`package.json\`, with ${from} inside it.`,
    message: `No \`package.json\` was found in ${from} or any folder above it within its git checkout.`,
  });
};

/**
 * The failure of a lookup whose manifests could not be read or decoded, or whose folders could not be listed.
 */
const unreadable = (error: { readonly message: string }) => {
  return WorkspaceNotFound.make({
    fix: 'Make every `package.json` of the repository valid JSON with a string `name`, `version` and `repository`, and its `workspaces` globs name folders the repository has, readable by the user running release-kit.',
    message: `The repository's manifests could not be read: ${error.message}.`,
  });
};

/**
 * The repository root at or above a folder, which must hold one, read from the root
 * manifest alone (`repositoryRoot` of `@microeinhundert/workspaces`). The search
 * never leaves the git checkout, and stops at `ceiling` where a test gives one.
 */
export const rootOf = Effect.fn('rootOf')(function* (folder: string, ceiling?: string) {
  return yield* repositoryRoot(folder, ceiling).pipe(
    Effect.catchTags({
      ManifestFolderMissing: notFound,
      PlatformError: unreadable,
    }),
  );
});

/**
 * The repository a folder lies in, read from its manifests (`repositoryAt` of `@microeinhundert/workspaces`): its root,
 * the nearest folder at or above it whose `package.json` declares `workspaces`, else the nearest one that holds a
 * `package.json` at all (a repository of one package), and its workspaces, those the root manifest's `workspaces` globs
 * name, or the root package alone where it declares none; a workspace whose manifest has no name is left out, as
 * release-kit, which runs on repositories it does not own, always did.
 */
export const folderRepository = Effect.fn('folderRepository')(function* (folder: string, ceiling?: string) {
  const repository = yield* repositoryAt(
    folder,
    Predicate.isUndefined(ceiling)
      ? {
          nameless: 'drop',
        }
      : {
          ceiling,
          nameless: 'drop',
        },
  ).pipe(
    Effect.catchTags({
      ManifestFolderMissing: notFound,
      PlatformError: unreadable,
      SchemaError: unreadable,
      WorkspaceGlobInvalid: unreadable,
    }),
  );

  return {
    root: repository.root,
    workspaces: repository.workspaces,
  };
});

/**
 * The repository a configuration file lies in (`folderRepository` of its folder).
 */
export const repositoryWorkspaces = Effect.fn('repositoryWorkspaces')(function* (configFile: string) {
  const path = yield* Path.Path;

  return yield* folderRepository(path.dirname(configFile));
});
