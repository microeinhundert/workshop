import { workspaceFolderList, workspaceName } from '@microeinhundert/oxlint-config/workspace-folders';
import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Array, Effect, FileSystem, Option, Order, Path, pipe, Record, Schema, String, Tuple } from 'effect';
import { Digest } from 'effect/crypto';

import { BundledWorkspaceMissing } from './pack-failures.ts';

/**
 * What `npm run build` bundles of the package itself, relative to the package: its sources, the configuration of the
 * build and the compile hints it applies to the bundle.
 */
export const OWN_SOURCES: readonly string[] = ['src', 'tooling/compile-hints', 'vite.config.ts', 'package.json'];

/**
 * The workspace packages the build bundles into the kit (`alwaysBundle` of `vite.config.ts`), by name.
 */
const BUNDLED_WORKSPACES: readonly string[] = ['@microeinhundert/effect-kit', '@microeinhundert/git', '@microeinhundert/harness-kit-shell-syntax', '@microeinhundert/kit-foundation'];

/**
 * Every workspace of the repository, as its folder and its name.
 */
const namedWorkspaces = Effect.fn('namedWorkspaces')(function* (repository: string) {
  const folders = yield* workspaceFolderList(repository);

  return yield* Effect.forEach(
    folders,
    (folder) => {
      return Effect.map(workspaceName(repository, folder), (name) => {
        return Tuple.make(folder, name);
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * What `npm run build` bundles, relative to the package at `root`: its own sources, then the `src/` of each workspace
 * package it bundles, found by name in the repository's workspaces wherever it sits; fails when one is not there.
 */
export const bundledSources = Effect.fn('bundledSources')(function* (root: string) {
  const path = yield* Path.Path;
  const repository = yield* workspaceRoot(root);
  const workspaces = yield* namedWorkspaces(repository);

  const bundled = Array.filter(workspaces, (workspace) => {
    return Array.contains(BUNDLED_WORKSPACES, Tuple.get(workspace, 1));
  });

  const missing = Array.difference(BUNDLED_WORKSPACES, Array.map(bundled, Tuple.get(1)));

  if (Array.isReadonlyArrayNonEmpty(missing)) {
    return yield* BundledWorkspaceMissing.make({
      message: `The build bundles ${Array.join(missing, ', ')}, which is not among the workspaces of ${repository}; add it, or drop it from BUNDLED_WORKSPACES (tooling/pack/source-hashes.ts) and alwaysBundle (vite.config.ts).`,
    });
  }

  const sources = Array.map(bundled, (workspace) => {
    return path.relative(root, path.join(repository, Tuple.get(workspace, 0), 'src'));
  });

  return [...OWN_SOURCES, ...sources];
});

/**
 * Where the build writes the hashes of the sources it bundled, relative to the package, beside the bundle.
 */
export const SOURCE_HASHES_FILE = 'dist/sources.sha256';

/**
 * What separates a file's hash from its path on its line, as `sha256sum` writes it.
 */
const HASH_SEPARATOR = '  ';

/**
 * The files below a source, relative to the package, or the source itself when it is a file.
 */
const sourceFiles = Effect.fn('sourceFiles')(function* (root: string, source: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const info = yield* fileSystem.stat(path.join(root, source));

  if (info.type !== 'Directory') {
    return [source];
  }

  const entries = yield* fileSystem.readDirectory(path.join(root, source), {
    recursive: true,
  });

  const files = yield* Effect.filter(
    entries,
    Effect.fnUntraced(function* (entry) {
      const found = yield* fileSystem.stat(path.join(root, source, entry));

      return found.type === 'File';
    }),
  );

  return Array.map(files, (file) => {
    return path.join(source, file);
  });
});

/**
 * The package manifest, relative to the package, which {@link OWN_SOURCES} names.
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
const hashedContent = Effect.fn('hashedContent')(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (file !== MANIFEST) {
    return yield* fileSystem.readFile(path.join(root, file));
  }

  const text = yield* fileSystem.readFileString(path.join(root, file));

  return yield* bundledManifest(text);
});

/**
 * The line of a file in the hashes text: its SHA-256 in hex, two spaces and its path, as `sha256sum` writes it.
 */
const hashLine = Effect.fn('hashLine')(function* (root: string, file: string) {
  const digest = yield* Digest.Digest;
  const content = yield* hashedContent(root, file);
  const hex = yield* digest.digestHex(Digest.sha256, content);

  return pipe(hex, String.concat(HASH_SEPARATOR), String.concat(file));
});

/**
 * The hashes of every file below the given sources of the package at `root`, one line each in path order, as the
 * build writes them to {@link SOURCE_HASHES_FILE}: what the bundle was built from, compared by content, so a checkout
 * that touches files without changing them leaves the bundle current.
 */
export const sourceHashes = Effect.fn('sourceHashes')(function* (root: string, sources: readonly string[]) {
  const files = yield* Effect.forEach(
    sources,
    (source) => {
      return sourceFiles(root, source);
    },
    {
      concurrency: 1,
    },
  );

  const lines = yield* pipe(
    files,
    Array.flatten,
    Array.sort(Order.String),
    Effect.forEach(
      (file) => {
        return hashLine(root, file);
      },
      {
        concurrency: 'unbounded',
      },
    ),
  );

  return pipe(lines, Array.join('\n'), String.concat('\n'));
});

/**
 * The lines of a hashes text.
 */
const hashLines = (text: string) => {
  return Array.filter(String.split(text, '\n'), String.isNonEmpty);
};

/**
 * The first file, in path order, whose hash differs between the hashes the bundle was built from and the current
 * ones, or that only one of them lists; none when they agree.
 */
export const changedSource = (built: string, current: string) => {
  const before = hashLines(built);
  const now = hashLines(current);

  return pipe(
    [...Array.difference(now, before), ...Array.difference(before, now)],
    Array.map((line) => {
      return Array.lastNonEmpty(String.split(line, HASH_SEPARATOR));
    }),
    Array.sort(Order.String),
    Array.head,
  );
};
