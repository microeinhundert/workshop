import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const pages = [
  { name: 'studio', script: true },
  { name: 'result', script: false },
  { name: 'generations', script: true },
  { name: 'batch', script: true },
];

/** Produce self-contained pages from readable templates and browser modules. */
export async function compilePages(root) {
  const [sharedStyles, navigation, deletionDialog] = await Promise.all([
    readFile(resolve(root, 'worker/ui/shared.css'), 'utf8'),
    readFile(resolve(root, 'worker/ui/navigation.html'), 'utf8'),
    readFile(resolve(root, 'worker/ui/delete-dialog.html'), 'utf8'),
  ]);
  const entries = await Promise.all(
    pages.map(async ({ name, script }) => {
      const path = resolve(root, 'worker', `${name}.html`);
      const [template, styles] = await Promise.all([
        readFile(path, 'utf8'),
        readFile(resolve(root, 'worker/ui', `${name}.css`), 'utf8'),
      ]);
      const nav = navigation
        .replace(
          '__LIBRARY_CURRENT__',
          name === 'generations'
            ? 'aria-current="page"'
            : ['result', 'batch'].includes(name)
              ? 'aria-current="true"'
              : '',
        )
        .replace(
          '__CONNECTION_CURRENT__',
          name === 'studio' ? 'aria-current="page"' : '',
        );
      let html = template
        .replace('__PAGE_STYLES__', () => sharedStyles + '\n' + styles)
        .replace('__STUDIO_NAV__', () => nav)
        .replace('__DELETE_DIALOG__', () => deletionDialog);
      if (script) {
        const bundle = await build({
          entryPoints: [resolve(root, 'worker/ui', `${name}.ts`)],
          bundle: true,
          write: false,
          format: 'iife',
          platform: 'browser',
          minify: true,
          target: 'es2022',
          banner: {
            js: `/*!\n${await readFile(resolve(root, 'node_modules/effect/LICENSE'), 'utf8')}\n*/`,
          },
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
