import { copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

import { build, type Plugin } from 'esbuild';

import { type CompiledFrontend, compileFrontend } from './lib/compile-frontend.ts';
import { readLicenses } from './lib/licenses.ts';
import { renderStudioAssetsModule, STUDIO_ASSETS_MODULE } from './lib/studio-assets.ts';

/**
 * Absolute path of the project root, one level above this script.
 */
const PROJECT_ROOT = resolve(import.meta.dirname, '..');

/**
 * Directory of the hosting package: the server bundle plus its `.openai` hosting manifest.
 */
const OUTPUT_DIRECTORY = resolve(PROJECT_ROOT, 'dist');

/**
 * Checked-in location of the bundled Worker, which `worker/index.d.ts` types for the preview server.
 */
const WORKER_PATH = resolve(PROJECT_ROOT, 'worker/index.js');

/**
 * Esbuild plugin that serves the compiled browser assets to the Worker bundle as the `studio:assets` module.
 * The frontend is compiled once up front, so every load returns the same rendered module source.
 */
const studioAssets = (frontend: CompiledFrontend): Plugin => {
  return {
    name: 'studio-assets',
    setup: (builder) => {
      // oxlint-disable-next-line eslint/require-unicode-regexp -- esbuild filters use Go regular expressions, which reject the u flag.
      builder.onResolve({ filter: /^studio:assets$/ }, () => {
        return { namespace: 'studio-assets', path: STUDIO_ASSETS_MODULE };
      });
      // oxlint-disable-next-line eslint/require-unicode-regexp -- esbuild filters use Go regular expressions, which reject the u flag.
      builder.onLoad({ filter: /.*/, namespace: 'studio-assets' }, () => {
        return { contents: renderStudioAssetsModule(frontend), loader: 'js' };
      });
    },
  };
};

/**
 * Browser assets compiled before the Worker bundle, which embeds them as strings.
 */
const frontend = await compileFrontend(PROJECT_ROOT);

// The deployed Worker stays unminified so the published artifact remains reviewable.
await build({
  banner: { js: await readLicenses(PROJECT_ROOT, ['purejsimage', 'effect', 'remix']) },
  bundle: true,
  entryPoints: [resolve(PROJECT_ROOT, 'src/app/worker.ts')],
  format: 'esm',
  jsx: 'automatic',
  jsxImportSource: 'remix/component',
  minify: false,
  outfile: WORKER_PATH,
  platform: 'neutral',
  plugins: [studioAssets(frontend)],
  target: 'es2022',
  tsconfig: resolve(PROJECT_ROOT, 'tsconfig.app.json'),
});

await mkdir(resolve(OUTPUT_DIRECTORY, 'server'), { recursive: true });

await mkdir(resolve(OUTPUT_DIRECTORY, '.openai'), { recursive: true });

await copyFile(WORKER_PATH, resolve(OUTPUT_DIRECTORY, 'server/index.js'));

await copyFile(resolve(PROJECT_ROOT, '.openai/hosting.json'), resolve(OUTPUT_DIRECTORY, '.openai/hosting.json'));
