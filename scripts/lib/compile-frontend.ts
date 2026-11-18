import { Array, Effect, FileSystem, HashSet, Option, Path, Record, Schema, String } from 'effect';
import { Digest } from 'effect/crypto';
import { build } from 'esbuild';

import { esbuild } from './esbuild.ts';
import { readLicenses } from './licenses.ts';

/**
 * Name of a stylesheet the Worker inlines into a page.
 */
export type StyleSheet = 'connection' | 'gallery' | 'group' | 'result' | 'shared';

/**
 * Compiled browser entries, shared chunks and per-page styles served by the Worker.
 */
export interface CompiledFrontend {
  readonly boot: string;
  readonly chunks: Record.ReadonlyRecord<string, string>;
  readonly script: string;
  readonly styles: Record.ReadonlyRecord<StyleSheet, string>;
  readonly version: string;
}

/**
 * Output file names of the two browser entry points: the boot loader and the hydrated Studio components.
 */
const ENTRY_FILES = { boot: 'boot.js', studio: 'studio.js' } as const;

/**
 * Entry output file names, used to tell entries apart from the shared chunks esbuild splits off.
 */
const ENTRY_FILE_NAMES = HashSet.fromIterable(Record.values(ENTRY_FILES));

/**
 * Project-relative source file of every stylesheet.
 */
const STYLE_SOURCES: Record.ReadonlyRecord<StyleSheet, string> = {
  connection: 'src/features/connections/ui/connection.css',
  gallery: 'src/features/generations/ui/gallery.css',
  group: 'src/features/generations/ui/group.css',
  result: 'src/features/results/ui/result.css',
  shared: 'src/shared/ui/shared.css',
};

/**
 * Length of the hex digest prefix used as the asset version.
 */
const VERSION_LENGTH = 16;

/**
 * Encodes the compiled files as JSON, the input of the content hash.
 */
const encodeFiles = Schema.encodeSync(Schema.fromJsonString(Schema.Record(Schema.String, Schema.String)));

/**
 * Reads every stylesheet concurrently, keyed by its {@link StyleSheet} name.
 */
const readStyles = Effect.fn('readStyles')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const reads = Record.map(STYLE_SOURCES, (source) => {
    return fileSystem.readFileString(path.resolve(root, source));
  });

  return yield* Effect.all(reads, { concurrency: 'unbounded' });
});

/**
 * Content hash of the compiled files, used as the asset version that busts browser caches on every change.
 * It is the first 16 hex characters of the SHA-256 of the files' JSON encoding.
 */
const hashFiles = Effect.fn('hashFiles')(function* (files: Record.ReadonlyRecord<string, string>) {
  const digest = yield* Digest.Digest;
  const hex = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(encodeFiles(files)));

  return String.takeLeft(hex, VERSION_LENGTH);
});

/**
 * Text of one compiled entry, or empty when esbuild produced no file of that name.
 */
const entryText = (files: Record.ReadonlyRecord<string, string>, name: string) => {
  return Option.getOrElse(Record.get(files, name), () => {
    return '';
  });
};

/**
 * Bundles the browser entries in memory (`write: false`) and keys each output file's text by its base name.
 */
const bundleBrowserEntries = Effect.fn('bundleBrowserEntries')(function* (root: string) {
  const path = yield* Path.Path;
  const banner = yield* readLicenses(root, ['effect', 'remix']);

  const { outputFiles } = yield* esbuild(async () => {
    return await build({
      banner: { js: banner },
      bundle: true,
      chunkNames: 'shared-[hash]',
      entryPoints: {
        boot: path.resolve(root, 'src/app/ui/entry.ts'),
        studio: path.resolve(root, 'src/app/ui/client-components.ts'),
      },
      format: 'esm',
      jsx: 'automatic',
      jsxImportSource: 'remix/component',
      minify: true,
      outdir: 'assets',
      platform: 'browser',
      splitting: true,
      target: 'es2022',
      tsconfig: path.resolve(root, 'tsconfig.app.json'),
      write: false,
    });
  });

  return Record.fromEntries(
    Array.map(outputFiles, (file) => {
      return [path.basename(file.path), file.text] as const;
    }),
  );
});

/**
 * Compiles the hydrated Remix components into minified, content-hashed ESM modules.
 * Output stays in memory; the caller embeds it into the Worker bundle or the test server.
 */
export const compileFrontend = Effect.fn('compileFrontend')(function* (root: string) {
  const files = yield* bundleBrowserEntries(root);

  const frontend: CompiledFrontend = {
    boot: entryText(files, ENTRY_FILES.boot),
    chunks: Record.filter(files, (_text, name) => {
      return !HashSet.has(ENTRY_FILE_NAMES, name);
    }),
    script: entryText(files, ENTRY_FILES.studio),
    styles: yield* readStyles(root),
    version: yield* hashFiles(files),
  };

  return frontend;
});
