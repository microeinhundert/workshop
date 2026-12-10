import { workspacesAt } from '@microeinhundert/workspaces';
import { Array, Effect, Path, Record } from 'effect';

import type { Workspace, WorkspacePackage } from '#src/features/vendoring/model/vendoring-plan.ts';
import { readManifest } from '#src/shared/api/package-manifest.ts';

/**
 * The workspace package in the repository-relative folder `directory`, read from its manifest.
 */
const workspacePackage = Effect.fnUntraced(function* (repository: string, directory: string) {
  const path = yield* Path.Path;
  const manifest = yield* readManifest(path.join(repository, directory, 'package.json'));

  const found: WorkspacePackage = {
    directory,
    manifest,
    name: manifest.fields.name,
  };

  return found;
});

/**
 * Every workspace package of the repository, by name: each folder the root manifest's `workspaces` globs name that
 * holds a `package.json`, wherever the globs put it; a folder without a manifest is skipped.
 */
export const readWorkspacePackages = Effect.fn('readWorkspacePackages')(function* (repository: string) {
  const workspaces = yield* workspacesAt(repository);

  const found = yield* Effect.forEach(
    Array.map(workspaces, ({ folder }) => {
      return folder;
    }),
    (directory) => {
      return workspacePackage(repository, directory);
    },
    {
      concurrency: 'unbounded',
    },
  );

  const workspace: Workspace = Record.fromIterableBy(found, ({ name }) => {
    return name;
  });

  return workspace;
});
