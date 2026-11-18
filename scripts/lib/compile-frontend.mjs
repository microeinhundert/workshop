import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
export async function compileFrontend(root) {
  const { outputFiles } = await build({
    entryPoints: {
      boot: resolve(root, 'worker/ui/entry.ts'),
      studio: resolve(root, 'worker/ui/components.ts'),
    },
    outdir: 'assets',
    splitting: true,
    chunkNames: 'shared-[hash]',
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    jsx: 'automatic',
    jsxImportSource: 'remix/component',
    banner: {
      js: `/*!\n${await readFile(resolve(root, 'node_modules/effect/LICENSE'), 'utf8')}\n${await readFile(resolve(root, 'node_modules/remix/LICENSE'), 'utf8')}\n*/`,
    },
  });
  const files = Object.fromEntries(
    outputFiles.map((file) => [file.path.split('/').at(-1), file.text]),
  );
  const script = files['studio.js'],
    boot = files['boot.js'];
  const chunks = Object.fromEntries(
    Object.entries(files).filter(
      ([name]) => name !== 'studio.js' && name !== 'boot.js',
    ),
  );
  const version = createHash('sha256')
    .update(JSON.stringify(files))
    .digest('hex')
    .slice(0, 16);
  const styles = Object.fromEntries(
    await Promise.all(
      [
        ['shared', 'shared'],
        ['gallery', 'generations'],
        ['group', 'batch'],
        ['connection', 'studio'],
        ['result', 'result'],
      ].map(async ([kind, name]) => [
        kind,
        await readFile(resolve(root, `worker/ui/${name}.css`), 'utf8'),
      ]),
    ),
  );
  return { script, boot, chunks, version, styles };
}
