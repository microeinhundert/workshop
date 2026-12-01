import { Array, Effect, FileSystem, Option, Path, pipe, Predicate, Record, Schema, String, Tuple } from 'effect';

/**
 * The one form a package's `test:coverage` script takes: environment assignments, the coverage switch among them, then
 * `vp test` with no argument of its own. The package's `vite.config.ts` turns the coverage on from `STUDIO_COVERAGE`, so
 * the arguments after `npm run test:coverage --` (`run`, files, `--run`) read as they would after `vp test`; a script
 * ending in a flag takes a trailing `run` as that flag's value or as a file filter instead.
 */
const OPEN_COVERAGE_SCRIPT = /^(?:\w+=\S+ )*STUDIO_COVERAGE=true (?:\w+=\S+ )*vp test$/u;

/**
 * The `test:coverage` scripts of the workspace, by package folder relative to the repository root (`apps/site`).
 */
type CoverageScripts = { readonly [folder in string]: string };

/**
 * Whether a `test:coverage` script has the one form that passes the arguments after it to `vp test` as they are.
 */
export const isOpenCoverageScript = (script: string): boolean => {
  return pipe(script, String.match(OPEN_COVERAGE_SCRIPT), Option.isSome);
};

/**
 * The scripts, by package folder, that do not have the open form.
 */
export const flagEndedCoverageScripts = (scripts: CoverageScripts): CoverageScripts => {
  return Record.filter(scripts, Predicate.not(isOpenCoverageScript));
};

/**
 * The root manifest's `workspaces` globs, each a folder followed by `/*`.
 */
const RootManifestSchema = Schema.Struct({
  workspaces: Schema.Array(Schema.String.check(Schema.isPattern(/\/\*$/u))),
});

/**
 * A package manifest, reduced to its `test:coverage` script.
 */
const PackageManifestSchema = Schema.Struct({
  scripts: Schema.Struct({
    'test:coverage': Schema.String.pipe(Schema.optionalKey),
  }).pipe(Schema.optionalKey),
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
 * The `test:coverage` script of the package in a folder below the root, with the folder, when the folder holds a
 * manifest with one.
 */
const coverageScript = Effect.fn('coverageScript')(function* (root: string, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const manifestPath = path.join(root, folder, 'package.json');
  const exists = yield* fileSystem.exists(manifestPath);

  if (!exists) {
    return Option.none<readonly [string, string]>();
  }

  const text = yield* fileSystem.readFileString(manifestPath);
  const manifest = yield* decodePackageManifest(text);

  return pipe(
    Option.fromNullishOr(manifest.scripts?.['test:coverage']),
    Option.map((script) => {
      return Tuple.make(folder, script);
    }),
  );
});

/**
 * The package folders below the root that a `workspaces` glob (`apps/*`) names, relative to the root.
 */
const workspaceFolders = Effect.fn('workspaceFolders')(function* (root: string, workspace: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const parent = pipe(workspace, String.slice(0, -2));
  const names = yield* fileSystem.readDirectory(path.join(root, parent));

  return Array.map(names, (name) => {
    return path.join(parent, name);
  });
});

/**
 * The `test:coverage` script of every workspace package that has one, by its folder relative to the repository root
 * (`apps/site`), from the folders the root manifest's `workspaces` name.
 */
export const workspaceCoverageScripts = Effect.fn('workspaceCoverageScripts')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(root, 'package.json'));
  const { workspaces } = yield* decodeRootManifest(text);

  const folders = yield* Effect.forEach(
    workspaces,
    (workspace) => {
      return workspaceFolders(root, workspace);
    },
    {
      concurrency: 'unbounded',
    },
  );

  const scripts = yield* Effect.forEach(
    Array.flatten(folders),
    (folder) => {
      return coverageScript(root, folder);
    },
    {
      concurrency: 'unbounded',
    },
  );

  return Record.fromEntries(Array.getSomes(scripts));
});
