import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { build } from 'esbuild';

import { readLicenses } from './licenses.ts';

/** Compiled browser entries, shared chunks and per-page styles served by the Worker. */
export interface CompiledFrontend {
  boot: string;
  chunks: Record<string, string>;
  script: string;
  styles: Record<StyleSheet, string>;
  version: string;
}

export type StyleSheet = 'connection' | 'gallery' | 'group' | 'result' | 'shared';

const ENTRY_FILES = { boot: 'boot.js', studio: 'studio.js' } as const;

const STYLE_SOURCES: Record<StyleSheet, string> = {
  connection: 'src/features/connections/ui/connection.css',
  gallery: 'src/features/generations/ui/gallery.css',
  group: 'src/features/generations/ui/group.css',
  result: 'src/features/results/ui/result.css',
  shared: 'src/shared/ui/shared.css',
};

async function readStyles(root: string): Promise<Record<StyleSheet, string>> {
  const entries = await Promise.all(
    Object.entries(STYLE_SOURCES).map(async ([sheet, path]) => {
      return [sheet, await readFile(resolve(root, path), 'utf8')] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<StyleSheet, string>;
}

/** Compiles the hydrated Remix components into minified, content-hashed ESM modules. */
export async function compileFrontend(root: string): Promise<CompiledFrontend> {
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
      return [file.path.split('/').at(-1) ?? file.path, file.text];
    }),
  );
  const entryNames = new Set<string>(Object.values(ENTRY_FILES));
  return {
    boot: files[ENTRY_FILES.boot] ?? '',
    chunks: Object.fromEntries(Object.entries(files).filter(([name]) => !entryNames.has(name))),
    script: files[ENTRY_FILES.studio] ?? '',
    styles: await readStyles(root),
    version: createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 16),
  };
}
