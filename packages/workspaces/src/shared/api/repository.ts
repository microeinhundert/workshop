import { Array, Effect, FileSystem, Function, Option, Path, pipe, Predicate, String } from 'effect';

import { repositoryRoot } from '#src/shared/api/repository-root.ts';
import { type ManifestGlobs, manifestGlobs, workspaceGlobs } from '#src/shared/lib/workspace-globs.ts';
import { decodeManifest, decodeWorkspaceManifest, type PackageManifest } from '#src/shared/model/package-manifest.ts';
import type { Repository, Workspace } from '#src/shared/model/workspace.ts';
import { ManifestFolderMissing } from '#src/shared/model/workspaces-failures.ts';

/**
 * The end of a manifest's path below the root, which leaves the workspace's folder when removed.
 */
const MANIFEST_SUFFIX = /\/package\.json$/u;

/**
 * The manifest in a folder, none where the folder holds no `package.json`; one that cannot be read or decoded fails.
 */
const manifestIn = Effect.fn('manifestIn')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(folder, 'package.json');
  const exists = yield* fileSystem.exists(file);

  if (!exists) {
    return Option.none<PackageManifest>();
  }

  const text = yield* fileSystem.readFileString(file);
  const manifest = yield* decodeManifest(text);

  return Option.some(manifest);
});

/**
 * The workspace in a folder below the root, read from its manifest once; none where the folder holds no manifest. A
 * manifest that cannot be decoded, one without a name included, fails.
 */
const workspaceIn = Effect.fn('workspaceIn')(function* (root: string, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = path.join(root, folder);
  const file = path.join(directory, 'package.json');
  const exists = yield* fileSystem.exists(file);

  if (!exists) {
    return Option.none<Workspace>();
  }

  const text = yield* fileSystem.readFileString(file);
  const manifest = yield* decodeWorkspaceManifest(text);

  return Option.some<Workspace>({
    directory,
    folder,
    manifest,
    name: manifest.name,
  });
});

/**
 * The workspaces whose manifests the globs match, below the root: `include` names manifests (`packages/*\/package.json`)
 * and `exclude` holds the `!` rules of `FileSystem.glob`, which read nothing inside a folder they name. Sorted by
 * folder, each once; a folder without a manifest is left out, and a manifest without a name fails.
 */
export const workspacesMatching = Effect.fn('workspacesMatching')(function* (root: string, { exclude, include }: ManifestGlobs) {
  const fileSystem = yield* FileSystem.FileSystem;

  const found = yield* Effect.forEach(
    include,
    (glob) => {
      return fileSystem.glob([glob, ...exclude], {
        root,
      });
    },
    {
      concurrency: 'unbounded',
    },
  );

  const folders = pipe(found, Array.flatten, Array.map(String.replace(MANIFEST_SUFFIX, '')), Array.dedupe, Array.sort(String.Order));

  const workspaces = yield* Effect.forEach(
    folders,
    (folder) => {
      return workspaceIn(root, folder);
    },
    {
      concurrency: 'unbounded',
    },
  );

  return Array.getSomes(workspaces);
});

/**
 * The workspaces the root manifest's `workspaces` globs name, none where the root has no manifest or it declares none.
 */
export const workspacesAt = Effect.fn('workspacesAt')(function* (root: string) {
  const manifest = yield* manifestIn(root);

  const globs = Option.match(manifest, {
    onNone: Function.constant([]),
    onSome: workspaceGlobs,
  });

  return yield* workspacesMatching(root, manifestGlobs(globs));
});

/**
 * The root of the repository a folder lies in: the nearest folder at or above `from` whose `package.json` declares
 * `workspaces`, else the nearest one that holds a `package.json` at all (a repository of one package), with its manifest.
 */
const rootManifest = Effect.fn('rootManifest')(function* (from: string) {
  const root = yield* repositoryRoot(from);

  const found = yield* manifestIn(root);

  const manifest = yield* Effect.fromOption(found, () => {
    return ManifestFolderMissing.make({
      from,
      message: `no folder at or above ${from} holds the package.json looked for`,
    });
  });

  return {
    manifest,
    root,
  };
});

/**
 * The workspaces of a repository whose root manifest declares the globs: those the globs name, or the root package alone
 * where it declares none (none where it has no name either).
 */
const workspacesOf = Effect.fn('workspacesOf')(function* (root: string, manifest: PackageManifest, globs: readonly string[]) {
  if (Array.isReadonlyArrayNonEmpty(globs)) {
    return yield* workspacesMatching(root, manifestGlobs(globs));
  }

  const { name } = manifest;

  if (Predicate.isUndefined(name)) {
    return [];
  }

  const own: Workspace = {
    directory: root,
    folder: '.',
    manifest,
    name,
  };

  return [own];
});

/**
 * The repository a folder lies in, read from its manifests: its root (`rootManifest`) and its workspaces, those the root
 * manifest's globs name, or the root package alone where it declares none. It fails with `ManifestFolderMissing` where
 * no folder above holds a manifest, and with the platform's error or a schema error where a manifest cannot be read or
 * decoded.
 */
export const repositoryAt = Effect.fn('repositoryAt')(function* (from: string) {
  const { manifest, root } = yield* rootManifest(from);
  const globs = workspaceGlobs(manifest);

  const workspaces = yield* workspacesOf(root, manifest, globs);

  const repository: Repository = {
    globs,
    manifest,
    root,
    workspaces,
  };

  return repository;
});
