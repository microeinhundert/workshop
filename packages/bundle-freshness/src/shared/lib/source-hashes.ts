import { hashSources } from '@microeinhundert/effect-kit';
import { workspaceRoot, workspacesAt } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Option, Path, Record, Schema, Tuple } from 'effect';

import type { BundleConfig } from '#src/shared/model/bundle-config.ts';
import { BundledWorkspaceMissing } from '#src/shared/model/pack-failures.ts';

/**
 * Every workspace of the repository, as its folder and its name.
 */
const namedWorkspaces = Effect.fn('namedWorkspaces')(function* (repository: string) {
  const workspaces = yield* workspacesAt(repository);

  return Array.map(workspaces, ({ folder, name }) => {
    return Tuple.make(folder, name);
  });
});

/**
 * What `npm run build` bundles, relative to the package at `root`: its own sources, then the `src/` of each workspace
 * package it bundles, found by name in the repository's workspaces wherever it sits; fails when one is not there.
 */
export const bundledSources = Effect.fn('bundledSources')(function* (root: string, config: BundleConfig) {
  const path = yield* Path.Path;
  const repository = yield* workspaceRoot(root);
  const workspaces = yield* namedWorkspaces(repository);

  const bundled = Array.filter(workspaces, (workspace) => {
    return Array.contains(config.bundledWorkspaces, Tuple.get(workspace, 1));
  });

  const missing = Array.difference(config.bundledWorkspaces, Array.map(bundled, Tuple.get(1)));

  if (Array.isReadonlyArrayNonEmpty(missing)) {
    return yield* BundledWorkspaceMissing.make({
      message: `The build bundles ${Array.join(missing, ', ')}, which is not among the workspaces of ${repository}; add it, or drop it from the bundled workspaces the kit tells the freshness guard about and from the devDependencies (package.json).`,
    });
  }

  const sources = Array.map(bundled, (workspace) => {
    return path.relative(root, path.join(repository, Tuple.get(workspace, 0), 'src'));
  });

  return [...config.ownSources, ...sources];
});

/**
 * Where the build writes the hashes of the sources it bundled, relative to the package, beside the bundle.
 */
export const SOURCE_HASHES_FILE = 'dist/sources.sha256';

/**
 * The package manifest, relative to the package, which the kit's own sources names.
 */
const MANIFEST = 'package.json';

/**
 * The fields of the manifest only the tooling reads, never the bundle: a change to them leaves the bundle current.
 */
const TOOLING_FIELDS: readonly string[] = ['scripts', 'devDependencies'];

/**
 * The manifest as a JSON object, read from its text and written back.
 */
const ManifestJson = Schema.fromJsonString(Schema.JsonObject);

/**
 * Reads the manifest's text as a JSON object, or none when it is not one.
 */
const decodeManifest = Schema.decodeOption(ManifestJson);

/**
 * Writes the manifest back as text.
 */
const encodeManifest = Schema.encodeEffect(ManifestJson);

/**
 * The bytes of a manifest's text the bundle depends on: every field but {@link TOOLING_FIELDS}, or the whole text when
 * it is not a JSON object.
 */
const bundledManifest = Effect.fnUntraced(function* (text: string) {
  const manifest = decodeManifest(text);

  if (Option.isNone(manifest)) {
    return new TextEncoder().encode(text);
  }

  const bundled = Record.filter(manifest.value, (_value, key) => {
    return !Array.contains(TOOLING_FIELDS, key);
  });

  // The fields were decoded as JSON a moment ago, so writing them back cannot fail.
  const encoded = yield* encodeManifest(bundled).pipe(Effect.orDie);

  return new TextEncoder().encode(encoded);
});

/**
 * What of a file the hashes cover: its bytes, or for the manifest the text of every field but {@link TOOLING_FIELDS},
 * so an edit to a script does not mark the bundle not current; a manifest that is not a JSON object counts by its
 * bytes.
 */
const hashedContent = Effect.fnUntraced(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (file !== MANIFEST) {
    return yield* fileSystem.readFile(path.join(root, file));
  }

  const text = yield* fileSystem.readFileString(path.join(root, file));

  return yield* bundledManifest(text);
});

/**
 * The hashes of every file below the given sources of the package at `root`, one line each in path order, as the
 * build writes them to {@link SOURCE_HASHES_FILE}: what the bundle was built from, compared by content, so a checkout
 * that touches files without changing them leaves the bundle current.
 */
export const sourceHashes = Effect.fn('sourceHashes')(function* (root: string, sources: readonly string[]) {
  const inputs = Array.map(sources, (source) => {
    return {
      root,
      source,
    };
  });

  return yield* hashSources(inputs, hashedContent);
});
