import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workerPath = resolve(projectRoot, 'worker/index.js');
const outputDirectory = resolve(projectRoot, 'dist');

// Bundle module boundaries for Workers; keep the deployed artifact readable.
await build({
  entryPoints: [resolve(projectRoot, 'worker/core.js')],
  outfile: workerPath,
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  loader: { '.html': 'text' },
  minify: false,
});
mkdirSync(resolve(outputDirectory, 'server'), { recursive: true });
mkdirSync(resolve(outputDirectory, '.openai'), { recursive: true });
copyFileSync(workerPath, resolve(outputDirectory, 'server/index.js'));
copyFileSync(
  resolve(projectRoot, '.openai/hosting.json'),
  resolve(outputDirectory, '.openai/hosting.json'),
);
