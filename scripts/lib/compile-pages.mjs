import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const pages = [
  { name: 'studio', script: true },
  { name: 'result', script: false },
  { name: 'generations', script: true },
];

/** Produce self-contained pages from readable templates and browser modules. */
export async function compilePages(root) {
  const entries = await Promise.all(
    pages.map(async ({ name, script }) => {
      const path = resolve(root, 'worker', `${name}.html`);
      const [template, styles] = await Promise.all([
        readFile(path, 'utf8'),
        readFile(resolve(root, 'worker/ui', `${name}.css`), 'utf8'),
      ]);
      let html = template.replace('__PAGE_STYLES__', () => styles);
      if (script) {
        const bundle = await build({
          entryPoints: [resolve(root, 'worker/ui', `${name}.js`)],
          bundle: true,
          write: false,
          format: 'iife',
          platform: 'browser',
          target: 'es2022',
        });
        html = html.replace('__PAGE_SCRIPT__', () =>
          bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'),
        );
      }
      return [path, html];
    }),
  );
  return new Map(entries);
}
