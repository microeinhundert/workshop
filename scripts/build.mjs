import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { compileFrontend } from './lib/compile-frontend.mjs';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workerPath = resolve(projectRoot, 'worker/index.js');
const outputDirectory = resolve(projectRoot, 'dist');

const frontend = await compileFrontend(projectRoot);

// Bundle module boundaries for Workers; keep the deployed artifact readable.
await build({
  entryPoints: [resolve(projectRoot, 'worker/core.ts')],
  outfile: workerPath,
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  jsx: 'automatic',
  jsxImportSource: 'remix/component',
  plugins: [
    {
      name: 'studio-assets',
      setup(builder) {
        builder.onResolve({ filter: /^studio:assets$/ }, () => ({
          path: 'studio:assets',
          namespace: 'studio-assets',
        }));
        builder.onLoad({ filter: /.*/, namespace: 'studio-assets' }, () => ({
          contents: `export const browserScript=${JSON.stringify(frontend.script)};export const browserBoot=${JSON.stringify(frontend.boot)};export const browserChunks=${JSON.stringify(frontend.chunks)};export const assetVersion=${JSON.stringify(frontend.version)};export const styles=${JSON.stringify(frontend.styles)};`,
          loader: 'js',
        }));
      },
    },
  ],
  minify: false,
  banner: {
    js: `/*!\n${readFileSync(resolve(projectRoot, 'node_modules/purejsimage/LICENSE'), 'utf8')}\n${readFileSync(resolve(projectRoot, 'node_modules/effect/LICENSE'), 'utf8')}\n${readFileSync(resolve(projectRoot, 'node_modules/remix/LICENSE'), 'utf8')}\n*/`,
  },
});
mkdirSync(resolve(outputDirectory, 'server'), { recursive: true });
mkdirSync(resolve(outputDirectory, '.openai'), { recursive: true });
copyFileSync(workerPath, resolve(outputDirectory, 'server/index.js'));
copyFileSync(
  resolve(projectRoot, '.openai/hosting.json'),
  resolve(outputDirectory, '.openai/hosting.json'),
);
