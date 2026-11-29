import { Effect, FileSystem, Path, Record } from 'effect';

import type { Workspace, WorkspacePackage } from '#src/features/vendoring/model/vendoring-plan.ts';
import { readManifest } from '#src/shared/api/package-manifest.ts';

/**
 * The glob, relative to the repository, of the manifests of the packages a Site checkout may vendor.
 */
const MANIFEST_PATTERN = 'packages/*/package.json';

/**
 * The workspace package whose manifest sits at the repository-relative path `manifestPath`, read from that manifest.
 */
const workspacePackage = Effect.fnUntraced(function* (repository: string, manifestPath: string) {
  const path = yield* Path.Path;
  const manifest = yield* readManifest(path.join(repository, manifestPath));

  const found: WorkspacePackage = {
    directory: path.dirname(manifestPath),
    manifest,
    name: manifest.fields.name,
  };

  return found;
});

/**
 * Every package in the repository's `packages/`, by name: each directory there that holds a `package.json`; a plain
 * file in `packages/` is skipped.
 */
export const readWorkspacePackages = Effect.fn('readWorkspacePackages')(function* (repository: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const manifestPaths = yield* fileSystem.glob(MANIFEST_PATTERN, {
    root: repository,
  });

  const found = yield* Effect.forEach(
    manifestPaths,
    (manifestPath) => {
      return workspacePackage(repository, manifestPath);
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
