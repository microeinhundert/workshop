import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';

import { Effect, Record as Records } from 'effect';
import { build } from 'esbuild';

import { readLicenses } from './licenses.ts';

/**
 * Compiled browser entries, shared chunks and per-page styles served by the Worker.
 */
export interface CompiledFrontend {
  boot: string;
  chunks: Record<string, string>;
  script: string;
  styles: Record<StyleSheet, string>;
  version: string;
}

/**
 * Name of a stylesheet the Worker inlines into a page.
 */
export type StyleSheet = 'connection' | 'gallery' | 'group' | 'result' | 'shared';

/**
 * Output file names of the two browser entry points: the boot loader and the hydrated Studio components.
 */
const ENTRY_FILES = { boot: 'boot.js', studio: 'studio.js' } as const;

/**
 * Entry output file names, used to tell entries apart from the shared chunks esbuild splits off.
 */
const ENTRY_FILE_NAMES = new Set<string>(Object.values(ENTRY_FILES));

/**
 * Project-relative source file of every stylesheet.
 */
const STYLE_SOURCES: Record<StyleSheet, string> = {
  connection: 'src/features/connections/ui/connection.css',
  gallery: 'src/features/generations/ui/gallery.css',
  group: 'src/features/generations/ui/group.css',
  result: 'src/features/results/ui/result.css',
  shared: 'src/shared/ui/shared.css',
};

/**
 * Reads every stylesheet concurrently, keyed by its {@link StyleSheet} name.
 */
const readStyles = async (root: string): Promise<Record<StyleSheet, string>> => {
  const reads = Records.map(STYLE_SOURCES, (path) => {
    return Effect.promise(async () => {
      return await readFile(resolve(root, path), 'utf8');
    });
  });

  return await Effect.runPromise(Effect.all(reads, { concurrency: 'unbounded' }));
};

/**
 * Content hash of the compiled files, used as the asset version that busts browser caches on every change.
 */
const hashFiles = (files: Record<string, string>) => {
  return createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 16);
};

/**
 * Compiles the hydrated Remix components into minified, content-hashed ESM modules.
 * Output stays in memory (`write: false`); the caller embeds it into the Worker bundle or the test server.
 */
export const compileFrontend = async (root: string): Promise<CompiledFrontend> => {
  const { outputFiles } = await build({
    banner: { js: await readLicenses(root, ['effect', 'remix']) },
    bundle: true,
    chunkNames: 'shared-[hash]',
    entryPoints: {
      boot: resolve(root, 'src/app/ui/entry.ts'),
      studio: resolve(root, 'src/app/ui/client-components.ts'),
    },
    format: 'esm',
    jsx: 'automatic',
    jsxImportSource: 'remix/component',
    minify: true,
    outdir: 'assets',
    platform: 'browser',
    splitting: true,
    target: 'es2022',
    tsconfig: resolve(root, 'tsconfig.app.json'),
    write: false,
  });

  const files = Object.fromEntries(
    outputFiles.map((file) => {
      return [basename(file.path), file.text];
    }),
  );

  return {
    boot: files[ENTRY_FILES.boot] ?? '',
    chunks: Records.filter(files, (_text, name) => {
      return !ENTRY_FILE_NAMES.has(name);
    }),
    script: files[ENTRY_FILES.studio] ?? '',
    styles: await readStyles(root),
    version: hashFiles(files),
  };
};
