import { Array, Effect, FileSystem, Path, pipe, Record, Schema, String } from 'effect';

import { RootManifestSchema } from '#src/shared/model/root-manifest.ts';
import type { Workspace } from '#src/shared/model/workspace.ts';

/**
 * The end of a manifest's path below the root, which leaves the workspace's folder when removed.
 */
const MANIFEST_SUFFIX = /\/package\.json$/u;

/**
 * The dependency entries of one kind in a package manifest, by package name.
 */
const DependencyEntriesSchema = Schema.Record(Schema.String, Schema.String).pipe(Schema.optionalKey);

/**
 * A package manifest, reduced to its name and the packages it depends on.
 */
const PackageManifestSchema = Schema.Struct({
  dependencies: DependencyEntriesSchema,
  devDependencies: DependencyEntriesSchema,
  name: Schema.String,
  optionalDependencies: DependencyEntriesSchema,
  peerDependencies: DependencyEntriesSchema,
});

/**
 * Decodes the text of the root `package.json`.
 */
const decodeRootManifest = Schema.decodeEffect(Schema.fromJsonString(RootManifestSchema));

/**
 * Decodes the text of a package's `package.json`.
 */
const decodePackageManifest = Schema.decodeEffect(Schema.fromJsonString(PackageManifestSchema));

/**
 * The workspace globs the root manifest declares.
 */
export const workspaceGlobs = Effect.fn('workspaceGlobs')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(root, 'package.json'));
  const manifest = yield* decodeRootManifest(text);

  return manifest.workspaces;
});

/**
 * The folders, relative to the root, that a workspace glob names and that hold a `package.json`.
 */
export const workspaceFolders = Effect.fn('workspaceFolders')(function* (root: string, glob: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const manifests = yield* fileSystem.glob(`${glob}/package.json`, {
    root,
  });

  return Array.map(manifests, String.replace(MANIFEST_SUFFIX, ''));
});

/**
 * The workspace in a folder below the root, read from its manifest.
 */
const workspaceIn = Effect.fn('workspaceIn')(function* (root: string, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(root, folder, 'package.json'));
  const manifest = yield* decodePackageManifest(text);

  const dependencies = Array.flatMap([manifest.dependencies, manifest.devDependencies, manifest.peerDependencies, manifest.optionalDependencies], (entries) => {
    return Record.keys(entries ?? {});
  });

  const workspace: Workspace = {
    dependencies: Array.dedupe(dependencies),
    folder,
    name: manifest.name,
  };

  return workspace;
});

/**
 * Every workspace folder of the repository, relative to the root, in the order its globs and folders sort, read from
 * the folders the root manifest's `workspaces` globs name: the list of workspaces is never written anywhere else.
 */
export const workspaceFolderList = Effect.fn('workspaceFolderList')(function* (root: string) {
  const globs = yield* workspaceGlobs(root);

  const folders = yield* Effect.forEach(
    globs,
    (glob) => {
      return workspaceFolders(root, glob);
    },
    {
      concurrency: 'unbounded',
    },
  );

  return pipe(folders, Array.flatten, Array.dedupe);
});

/**
 * Every workspace of the repository, read from its manifest, in the order of `workspaceFolderList`.
 */
export const workspaces = Effect.fn('workspaces')(function* (root: string) {
  const folders = yield* workspaceFolderList(root);

  return yield* Effect.forEach(
    folders,
    (folder) => {
      return workspaceIn(root, folder);
    },
    {
      concurrency: 'unbounded',
    },
  );
});
