import { Array, Effect, FileSystem, Function, Option, Path, pipe, Schema, String } from 'effect';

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
 * One of the checkout's own workspace packages: its name and the folder that holds it.
 */
export interface WorkspacePackage {
  readonly directory: string;
  readonly name: string;
}

/**
 * Which workspace packages the check reads:
 *
 * - `manifests`: the glob, relative to the checkout, of their manifests. A folder that does not exist matches nothing.
 * - `scope`: the prefix their names start with, such as `@acme/`; every workspace package when absent.
 */
export interface WorkspaceSelection {
  readonly manifests: string;
  readonly scope: Option.Option<string>;
}

/**
 * Whether a package name is in the selection's scope.
 */
const inScope = (scope: Option.Option<string>, name: string) => {
  return Option.match(scope, {
    onNone: Function.constTrue,
    onSome: (prefix) => {
      return pipe(name, String.startsWith(prefix));
    },
  });
};

/**
 * The workspace package whose manifest sits at the checkout-relative path `manifestPath`, if it is in scope.
 */
const workspacePackage = Effect.fnUntraced(function* (root: string, manifestPath: string, scope: Option.Option<string>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const { name } = yield* Effect.flatMap(fileSystem.readFileString(path.join(root, manifestPath)), decodeManifest);

  if (!inScope(scope, name)) {
    return Option.none<WorkspacePackage>();
  }

  return Option.some<WorkspacePackage>({
    directory: path.dirname(path.join(root, manifestPath)),
    name,
  });
});

/**
 * The checkout's own workspace packages in the selection, read from the manifests of its workspaces below `root`.
 */
export const workspacePackages = Effect.fn('workspacePackages')(function* (root: string, { manifests, scope }: WorkspaceSelection) {
  const fileSystem = yield* FileSystem.FileSystem;

  const found = yield* fileSystem.glob(manifests, {
    root,
  });

  const packages = yield* Effect.forEach(
    found,
    (manifestPath) => {
      return workspacePackage(root, manifestPath, scope);
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(packages);
});
