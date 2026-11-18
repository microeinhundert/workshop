import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { compilePages } from './lib/compile-pages.mjs';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workerPath = resolve(projectRoot, 'worker/index.js');
const outputDirectory = resolve(projectRoot, 'dist');

const pages = await compilePages(projectRoot);

// Bundle module boundaries for Workers; keep the deployed artifact readable.
await build({
  entryPoints: [resolve(projectRoot, 'worker/core.ts')],
  outfile: workerPath,
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  loader: { '.html': 'text' },
  plugins: [
    {
      name: 'studio-pages',
      setup(builder) {
        builder.onLoad({ filter: /\.html$/ }, (args) => {
          const contents = pages.get(args.path);
          return contents === undefined ? undefined : { contents, loader: 'text' };
        });
      },
    },
  ],
  minify: false,
  banner: {
    js: `/*!\n${readFileSync(resolve(projectRoot, 'node_modules/purejsimage/LICENSE'), 'utf8')}\n${readFileSync(resolve(projectRoot, 'node_modules/effect/LICENSE'), 'utf8')}\n*/`,
  },
});
mkdirSync(resolve(outputDirectory, 'server'), { recursive: true });
mkdirSync(resolve(outputDirectory, '.openai'), { recursive: true });
copyFileSync(workerPath, resolve(outputDirectory, 'server/index.js'));
copyFileSync(
  resolve(projectRoot, '.openai/hosting.json'),
  resolve(outputDirectory, '.openai/hosting.json'),
);
