import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Result } from 'effect';

import { bundleBrowserEntries } from '#src/app/vite/browser-bundle.ts';
import { BROWSER_ENTRIES, builtBrowserProject, projectOf } from '#tests/helpers/browser-projects.ts';
import { assetsOf, codeOf, entryNames, sharedNames } from '#tests/helpers/bundle-files.ts';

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
