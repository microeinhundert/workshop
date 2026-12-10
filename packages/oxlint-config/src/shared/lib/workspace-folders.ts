import { Array, Effect, FileSystem, Path, pipe, Predicate, Schema, String } from 'effect';

import { globsOf, RootManifestSchema } from './root-manifest.ts';

// The workspace folders of the repository, for this package's own rules and scripts. This package lints the one that
// shares workspace discovery with every other package (`@microeinhundert/workspaces`), so it cannot depend on it (a
// dependency cycle between a package and its linter) and keeps this internal copy, which is not exported.

/**
 * The end of a manifest's path below the root, which leaves the workspace's folder when removed.
 */
const MANIFEST_SUFFIX = /\/package\.json$/u;

/**
 * Decodes the text of a workspace's `package.json` into its name.
 */
const decodeWorkspaceManifest = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      name: Schema.String,
    }),
  ),
);

/**
 * Decodes the text of the root `package.json`.
 */
const decodeRootManifest = Schema.decodeEffect(Schema.fromJsonString(RootManifestSchema));

/**
 * The workspace globs the root manifest declares.
 */
export const workspaceGlobs = Effect.fn('workspaceGlobs')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(root, 'package.json'));
  const manifest = yield* decodeRootManifest(text);

  return globsOf(manifest);
});

/**
 * The start of a workspace glob that takes the folders it names out of those the other globs name.
 */
const NEGATION = '!';

/**
 * The folders, relative to the root, that a workspace glob names and that hold a `package.json`, sorted, leaving out
 * those the `!` rules of `exclude` name: a negated workspace glob (`!packages/sandbox`) is such a rule of
 * `FileSystem.glob`, which reads nothing inside a folder it excludes.
 */
export const workspaceFolders = Effect.fn('workspaceFolders')(function* (root: string, glob: string, exclude: readonly string[] = []) {
  const fileSystem = yield* FileSystem.FileSystem;

  const manifests = yield* fileSystem.glob([`${glob}/package.json`, ...exclude], {
    root,
  });

  return pipe(manifests, Array.map(String.replace(MANIFEST_SUFFIX, '')), Array.sort(String.Order));
});

/**
 * Every workspace folder of the repository, relative to the root, in the order its globs and folders sort, read from
 * the folders the root manifest's `workspaces` globs name, without those a negated glob (`!packages/sandbox`) takes
 * out: the list of workspaces is never written anywhere else.
 */
export const workspaceFolderList = Effect.fn('workspaceFolderList')(function* (root: string) {
  const globs = yield* workspaceGlobs(root);
  const negated = Array.filter(globs, String.startsWith(NEGATION));
  const included = Array.filter(globs, Predicate.not(String.startsWith(NEGATION)));

  const folders = yield* Effect.forEach(
    included,
    (glob) => {
      return workspaceFolders(root, glob, negated);
    },
    {
      concurrency: 'unbounded',
    },
  );

  return pipe(folders, Array.flatten, Array.dedupe);
});

/**
 * The name of the workspace in a folder below the root, read from its `package.json`, for tooling and tests that need
 * a workspace's name alone.
 */
export const workspaceName = Effect.fn('workspaceName')(function* (root: string, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(root, folder, 'package.json'));
  const { name } = yield* decodeWorkspaceManifest(text);

  return name;
});
