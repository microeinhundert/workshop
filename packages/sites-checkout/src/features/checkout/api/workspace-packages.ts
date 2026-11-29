import { Effect, FileSystem, Path, Record } from 'effect';

import type { Workspace, WorkspacePackage } from '#src/features/vendoring/model/vendoring-plan.ts';
import { readManifest } from '#src/shared/api/package-manifest.ts';

/**
 * The workspace directory that holds the packages a Site checkout may vendor.
 */
const PACKAGES = 'packages';

/**
 * The workspace package in the given directory of `packages/`, read from its manifest.
 */
const workspacePackage = Effect.fnUntraced(function* (repository: string, entry: string) {
  const path = yield* Path.Path;
  const directory = `${PACKAGES}/${entry}`;
  const manifest = yield* readManifest(path.join(repository, directory, 'package.json'));

  const found: WorkspacePackage = {
    directory,
    manifest,
    name: manifest.fields.name,
  };

  return found;
});

/**
 * Every package in the repository's `packages/`, by name: each directory there that holds a `package.json`.
 */
export const readWorkspacePackages = Effect.fn('readWorkspacePackages')(function* (repository: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const entries = yield* fileSystem.readDirectory(path.join(repository, PACKAGES));

  const packageDirectories = yield* Effect.filter(
    entries,
    (entry) => {
      return fileSystem.exists(path.join(repository, PACKAGES, entry, 'package.json'));
    },
    {
      concurrency: 'unbounded',
    },
  );

  const found = yield* Effect.forEach(
    packageDirectories,
    (entry) => {
      return workspacePackage(repository, entry);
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
