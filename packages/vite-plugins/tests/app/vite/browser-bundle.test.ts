import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Result } from 'effect';

import { bundleBrowserEntries } from '#src/app/vite/browser-bundle.ts';
import { BROWSER_ENTRIES, builtBrowserProject, projectOf } from '#tests/helpers/browser-projects.ts';
import { assetsOf, chunksOf, codeOf, entryNames, sharedNames } from '#tests/helpers/bundle-files.ts';

/**
 * A project whose `hydrate` entry and the module it imports lazily both import `shared.ts`, as the Site's entry and app
 * both import `effect`.
 */
const ENTRY_SHARING_PROJECT = {
  'document.ts': 'export const page = 1;\n',
  'greeting.ts': "import { shout } from './shared.ts';\n\nexport const greeting = shout('hello');\n",
  'hydrate.ts': "import { shout } from './shared.ts';\n\nvoid import('./greeting.ts').then(({ greeting }) => {\n  document.title = shout(greeting);\n});\n",
  'shared.ts': 'export const shout = (text: string): string => {\n  return text.toUpperCase();\n};\n',
};

layer(NodeServices.layer)('Browser bundle', (it) => {
  it.effect('emits each entry under its name', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      assert.sameMembers(entryNames(files), ['document.js', 'hydrate.js']);
    });
  });

  it.effect('splits a dynamically imported module into a content-hashed shared chunk', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      assert.match(Array.join(sharedNames(files), ','), /^shared-[\w-]+\.js$/u);
    });
  });

  it.effect('joins the CSS modules the entries import into one content-hashed stylesheet', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      const stylesheets = Array.map(assetsOf(files), (asset) => {
        return asset.fileName;
      });

      assert.match(Array.join(stylesheets, ','), /^studio-[\w-]+\.css$/u);
    });
  });

  it.effect('scopes class names as the Worker does', () => {
    return Effect.gen(function* () {
      const files = yield* builtBrowserProject;

      assert.match(Array.join(codeOf(files, 'document.js'), ''), /page_[\da-f]{6}/u);
    });
  });

  it.effect('keeps the modules an entry shares with its lazy chunk out of the entry, so no chunk imports an entry', () => {
    return Effect.gen(function* () {
      const root = yield* projectOf(ENTRY_SHARING_PROJECT);

      const files = yield* bundleBrowserEntries({
        define: {},
        entries: BROWSER_ENTRIES,
        root,
      });

      const entryImports = Array.flatMap(chunksOf(files), (chunk) => {
        return Array.map(Array.intersection(chunk.imports, entryNames(files)), (entry) => {
          return `${chunk.fileName} imports ${entry}`;
        });
      });

      assert.deepStrictEqual(entryImports, []);
    });
  });

  it.effect('fails when an entry does not exist', () => {
    return Effect.gen(function* () {
      const root = yield* projectOf({});

      const result = yield* Effect.result(
        bundleBrowserEntries({
          define: {},
          entries: BROWSER_ENTRIES,
          root,
        }),
      );

      assert.isTrue(Result.isFailure(result));
    });
  });
});
