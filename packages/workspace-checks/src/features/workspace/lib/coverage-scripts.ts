import { workspaceFolderList } from '@microeinhundert/oxlint-config/workspace-folders';
import { Array, Effect, FileSystem, Option, Path, pipe, Predicate, Record, Schema, String, Tuple } from 'effect';

/**
 * The one form a package's `test:coverage` script takes: environment assignments, the coverage switch among them, then
 * `vp test` with no argument of its own. The package's `vite.config.ts` turns the coverage on from `HOUSE_COVERAGE`, so
 * the arguments after `npm run test:coverage --` (`run`, files, `--run`) read as they would after `vp test`; a script
 * ending in a flag takes a trailing `run` as that flag's value or as a file filter instead.
 */
const OPEN_COVERAGE_SCRIPT = /^(?:\w+=\S+ )*HOUSE_COVERAGE=true (?:\w+=\S+ )*vp test$/u;

/**
 * The `test:coverage` scripts of the workspace, by package folder relative to the repository root (`projects/studio/apps/site`).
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
 * A package manifest, reduced to its `test:coverage` script.
 */
const PackageManifestSchema = Schema.Struct({
  scripts: Schema.Struct({
    'test:coverage': Schema.String.pipe(Schema.optionalKey),
  }).pipe(Schema.optionalKey),
});

/**
 * Decodes the text of a package's `package.json`.
 */
const decodePackageManifest = Schema.decodeEffect(Schema.fromJsonString(PackageManifestSchema));

/**
 * The `test:coverage` script of the package in a workspace folder below the root, with the folder, when its manifest
 * has one.
 */
const coverageScript = Effect.fn('coverageScript')(function* (root: string, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const manifestPath = path.join(root, folder, 'package.json');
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
 * The `test:coverage` script of every workspace package that has one, by its folder relative to the repository root
 * (`projects/studio/apps/site`), from the folders the root manifest's `workspaces` name.
 */
export const workspaceCoverageScripts = Effect.fn('workspaceCoverageScripts')(function* (root: string) {
  const folders = yield* workspaceFolderList(root);

  const scripts = yield* Effect.forEach(
    folders,
    (folder) => {
      return coverageScript(root, folder);
    },
    {
      concurrency: 'unbounded',
    },
  );

  return Record.fromEntries(Array.getSomes(scripts));
});
