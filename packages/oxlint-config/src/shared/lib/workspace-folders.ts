import { Array, Effect, FileSystem, Path, pipe, Schema, String } from 'effect';

import { RootManifestSchema } from './root-manifest.ts';

/**
 * The end of a manifest's path below the root, which leaves the workspace's folder when removed.
 */
const MANIFEST_SUFFIX = /\/package\.json$/u;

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
