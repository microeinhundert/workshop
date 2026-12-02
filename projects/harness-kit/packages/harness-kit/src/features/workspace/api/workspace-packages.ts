import { Array, Effect, FileSystem, Function, Option, Path, pipe, Predicate, Schema, String } from 'effect';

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
 * The checkout's root manifest, reduced to the workspace globs it declares: npm's and Yarn's array of globs, or Yarn's
 * `{ packages }`.
 */
const RootManifestSchema = Schema.Struct({
  workspaces: Schema.optionalKey(
    Schema.Union([
      Schema.Array(Schema.String),
      Schema.Struct({
        packages: Schema.Array(Schema.String).pipe(Schema.optionalKey),
      }),
    ]),
  ),
});

/**
 * The root manifest's `workspaces`, in either form.
 */
type DeclaredWorkspaces = (typeof RootManifestSchema.Type)['workspaces'];

/**
 * Whether the root manifest's `workspaces` is the array of globs.
 */
const isGlobList = Schema.is(Schema.Array(Schema.String));

/**
 * The globs of the root manifest's `workspaces`, in either form; none when it declares none.
 */
const globsOf = (workspaces: DeclaredWorkspaces): readonly string[] => {
  if (isGlobList(workspaces)) {
    return workspaces;
  }

  return workspaces?.packages ?? [];
};

/**
 * Decodes the checkout's root manifest from its text.
 */
const decodeRootManifest = Schema.decodeEffect(Schema.fromJsonString(RootManifestSchema));

/**
 * The start of a workspace glob that takes folders out of the ones the others name.
 */
const NEGATED_GLOB = '!';

/**
 * The globs that find the workspace manifests, and the patterns of what they leave out.
 */
interface ManifestGlobs {
  readonly exclude: readonly string[];
  readonly include: readonly string[];
}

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
 * - `manifests`: the glob, relative to the checkout, of their manifests; when absent, the manifests of the folders the
 *   root manifest's `workspaces` globs name. A folder that does not exist matches nothing.
 * - `scope`: the prefix their names start with, such as `@acme/`; every workspace package when absent.
 */
export interface WorkspaceSelection {
  readonly manifests: Option.Option<string>;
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
 * The manifest globs of a list of workspace globs: one `<glob>/package.json` per glob, and the folders a negated glob
 * takes out with their manifests.
 */
const manifestGlobsOf = (globs: readonly string[]): ManifestGlobs => {
  const negated = Array.filter(globs, String.startsWith(NEGATED_GLOB));
  const included = Array.filter(globs, Predicate.not(String.startsWith(NEGATED_GLOB)));

  return {
    exclude: Array.flatMap(negated, (glob) => {
      const folders = pipe(glob, String.slice(NEGATED_GLOB.length));

      return [folders, `${folders}/package.json`];
    }),
    include: Array.map(included, (glob) => {
      return `${glob}/package.json`;
    }),
  };
};

/**
 * The manifest globs the checkout's root manifest declares, one `<glob>/package.json` per workspace glob, and the
 * folders a negated glob takes out with their manifests; none when the checkout has no root manifest or it declares
 * no workspaces.
 */
const declaredManifests = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const manifestPath = path.join(root, 'package.json');
  const exists = yield* fileSystem.exists(manifestPath);

  if (!exists) {
    const none: ManifestGlobs = {
      exclude: [],
      include: [],
    };

    return none;
  }

  const { workspaces } = yield* Effect.flatMap(fileSystem.readFileString(manifestPath), decodeRootManifest);

  return manifestGlobsOf(globsOf(workspaces));
});

/**
 * The checkout-relative paths of the workspace manifests: those the configured glob matches, or those the root
 * manifest's globs match, each once.
 */
const manifestPaths = Effect.fnUntraced(function* (root: string, manifests: Option.Option<string>) {
  const fileSystem = yield* FileSystem.FileSystem;

  const { exclude, include } = yield* Option.match(manifests, {
    onNone: () => {
      return declaredManifests(root);
    },
    onSome: (glob) => {
      const configured: ManifestGlobs = {
        exclude: [],
        include: [glob],
      };

      return Effect.succeed(configured);
    },
  });

  const found = yield* Effect.forEach(
    include,
    (glob) => {
      return fileSystem.glob(glob, {
        exclude,
        root,
      });
    },
    {
      concurrency: 1,
    },
  );

  return pipe(found, Array.flatten, Array.dedupe);
});

/**
 * The checkout's own workspace packages in the selection, read from the manifests of its workspaces below `root`.
 */
export const workspacePackages = Effect.fn('workspacePackages')(function* (root: string, { manifests, scope }: WorkspaceSelection) {
  const found = yield* manifestPaths(root, manifests);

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
