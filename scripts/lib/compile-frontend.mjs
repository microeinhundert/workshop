import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
export async function compileFrontend(root) {
  const { outputFiles } = await build({
    entryPoints: [resolve(root, 'worker/ui/entry.ts')],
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
  const script = outputFiles[0].text,
    version = createHash('sha256').update(script).digest('hex').slice(0, 16);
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
  return { script, version, styles };
}
