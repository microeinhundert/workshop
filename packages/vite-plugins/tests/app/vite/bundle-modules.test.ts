import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Record } from 'effect';

import { bundleBrowserEntries } from '#src/app/vite/browser-bundle.ts';
import { moduleName, moduleSizes } from '#src/app/vite/bundle-modules.ts';
import { BROWSER_ENTRIES, BROWSER_PROJECT, projectOf } from '#tests/helpers/browser-projects.ts';

layer(NodeServices.layer)('Bundle modules', (it) => {
  it.effect("names a dependency's module by its path below the last node_modules", () => {
    return Effect.gen(function* () {
      const name = yield* moduleName('/repo/apps/site', '/repo/node_modules/.pnpm/x/node_modules/effect/dist/ByteSize.js');

      assert.strictEqual(name, 'effect/dist/ByteSize.js');
    });
  });

  it.effect('names a module of the project or a workspace package by its path relative to the project root', () => {
    return Effect.gen(function* () {
      const own = yield* moduleName('/repo/apps/site', '/repo/apps/site/src/app/ui/hydrate-entry.ts');
      const workspace = yield* moduleName('/repo/apps/site', '/repo/packages/ui/src/motion.ts');

      assert.deepStrictEqual([own, workspace], ['src/app/ui/hydrate-entry.ts', '../../packages/ui/src/motion.ts']);
    });
  });

  it.effect('names a virtual module without its marker and a module without its query', () => {
    return Effect.gen(function* () {
      const virtual = yield* moduleName('/repo/apps/site', '\0vite/preload-helper.js');
      const queried = yield* moduleName('/repo/apps/site', '/repo/apps/site/src/page.module.css?used');

      assert.deepStrictEqual([virtual, queried], ['vite/preload-helper.js', 'src/page.module.css']);
    });
  });

  it.effect('measures the rendered code of every module the bundle holds, by its name', () => {
    return Effect.gen(function* () {
      const root = yield* projectOf(BROWSER_PROJECT);

      const { files, sizes: measured } = yield* bundleBrowserEntries({
        define: {},
        entries: BROWSER_ENTRIES,
        keptOut: [],
        root,
      });

      const sizes = yield* moduleSizes(files, root);

      assert.includeMembers(Record.keys(sizes), ['document.ts', 'greeting.ts', 'hydrate.ts']);
      assert.isAbove(sizes['greeting.ts'] ?? 0, 0);
      assert.deepStrictEqual(measured, sizes);
    });
  });
});
