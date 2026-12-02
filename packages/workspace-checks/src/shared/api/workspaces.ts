import { workspaceFolderList } from '@microeinhundert/oxlint-config/workspace-folders';
import { Array, Effect, FileSystem, Path, Record, Schema } from 'effect';

import type { Workspace } from '#src/shared/model/workspace.ts';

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
 * Decodes the text of a package's `package.json`.
 */
const decodePackageManifest = Schema.decodeEffect(Schema.fromJsonString(PackageManifestSchema));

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
