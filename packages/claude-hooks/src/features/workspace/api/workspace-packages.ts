import { Array, Effect, FileSystem, Option, Path, pipe, Schema, String } from 'effect';

/**
 * The glob, relative to the checkout, of the manifests of its workspaces: the subfolders of the folders the root
 * `package.json` lists. A folder that does not exist matches nothing, and a plain file in one is skipped.
 */
const MANIFEST_PATTERN = '{apps,packages}/*/package.json';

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
 * The `@studio/*` package whose manifest sits at the checkout-relative path `manifestPath`, if it has that scope.
 */
const workspacePackage = Effect.fnUntraced(function* (root: string, manifestPath: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const { name } = yield* Effect.flatMap(fileSystem.readFileString(path.join(root, manifestPath)), decodeManifest);

  if (!pipe(name, String.startsWith(STUDIO_SCOPE))) {
    return Option.none<WorkspacePackage>();
  }

  return Option.some<WorkspacePackage>({
    directory: path.dirname(path.join(root, manifestPath)),
    name,
  });
});

/**
 * The checkout's own `@studio/*` packages, read from the manifests of its workspaces below `root`.
 */
export const workspacePackages = Effect.fn('workspacePackages')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const manifests = yield* fileSystem.glob(MANIFEST_PATTERN, {
    root,
  });

  const packages = yield* Effect.forEach(
    manifests,
    (manifestPath) => {
      return workspacePackage(root, manifestPath);
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(packages);
});
