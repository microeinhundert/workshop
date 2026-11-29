import { Array, Effect, FileSystem, Option, Path, pipe, Schema, String } from 'effect';

/**
 * The folders of the checkout whose subfolders are npm workspaces, as the root `package.json` lists them.
 */
const WORKSPACE_FOLDERS = ['apps', 'packages'];

/**
 * The scope of the repository's own packages.
 */
const STUDIO_SCOPE = '@studio/';

/**
 * The one field of a workspace manifest the check reads.
 */
const ManifestSchema = Schema.Struct({
  name: Schema.String,
});

/**
 * Decodes a workspace manifest from its text.
 */
const decodeManifest = Schema.decodeEffect(Schema.fromJsonString(ManifestSchema));

/**
 * One of the checkout's own `@studio/*` packages: its name and the folder that holds it.
 */
export interface WorkspacePackage {
  readonly directory: string;
  readonly name: string;
}

/**
 * The `@studio/*` package in a workspace folder, if the folder has a manifest with that scope.
 */
const workspacePackage = Effect.fnUntraced(function* (directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const manifest = path.join(directory, 'package.json');

  if (!(yield* fileSystem.exists(manifest))) {
    return Option.none<WorkspacePackage>();
  }

  const { name } = yield* Effect.flatMap(fileSystem.readFileString(manifest), decodeManifest);

  if (!pipe(name, String.startsWith(STUDIO_SCOPE))) {
    return Option.none<WorkspacePackage>();
  }

  return Option.some<WorkspacePackage>({
    directory,
    name,
  });
});

/**
 * The workspace folders below one of the checkout's workspace folders, none when it does not exist.
 */
const workspaceDirectories = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (!(yield* fileSystem.exists(folder))) {
    return Array.empty<string>();
  }

  const entries = yield* fileSystem.readDirectory(folder);

  return Array.map(Array.sort(entries, String.Order), (entry) => {
    return path.join(folder, entry);
  });
});

/**
 * The checkout's own `@studio/*` packages, read from the manifests of its workspaces below `root`.
 */
export const workspacePackages = Effect.fn('workspacePackages')(function* (root: string) {
  const path = yield* Path.Path;

  const directories = yield* Effect.forEach(
    WORKSPACE_FOLDERS,
    (folder) => {
      return workspaceDirectories(path.join(root, folder));
    },
    {
      concurrency: 1,
    },
  );

  const packages = yield* Effect.forEach(Array.flatten(directories), workspacePackage, {
    concurrency: 1,
  });

  return Array.getSomes(packages);
});
