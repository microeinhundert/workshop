import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function, Option, Record, String } from 'effect';

import { bundleBrowserEntries, bundleUnminifiedEntries } from '#src/app/vite/browser-bundle.ts';
import { lineModules, moduleName, moduleSizes } from '#src/app/vite/bundle-modules.ts';
import { BROWSER_ENTRIES, BROWSER_PROJECT, projectOf } from '#tests/helpers/browser-projects.ts';
import { chunksOf } from '#tests/helpers/bundle-files.ts';

/**
 * A module that builds a big table with the call of a pure constructor, beside the one export the entry reads.
 */
const TABLES = "import { LookupTable } from './lookup-table.ts';\n\nexport const used = 'used';\n\nexport const table = LookupTable.make({\n  marker: 'A_TABLE_OF_SOME_LENGTH_THAT_THE_BUNDLE_MEASURES',\n});\n";

/**
 * A project whose `hydrate` entry reads only `used` of {@link TABLES}, so the bundler drops the table.
 */
const DROPPED_TABLE_PROJECT = {
  'document.ts': 'export const page = 1;\n',
  'hydrate.ts': "import { used } from './tables.ts';\n\ndocument.title = used;\n",
  'lookup-table.ts': 'export const LookupTable = {\n  make: <Entries>(entries: Entries): Entries => {\n    return entries;\n  },\n};\n',
  'tables.ts': TABLES,
};

/**
 * {@link DROPPED_TABLE_PROJECT} with an entry that also reads the table, so the bundle keeps it.
 */
const KEPT_TABLE_PROJECT = {
  ...DROPPED_TABLE_PROJECT,
  'hydrate.ts': "import { table, used } from './tables.ts';\n\ndocument.title = used + Object.keys(table).join();\n",
};

/**
 * The measured size of `tables.ts` in the browser bundle of a project.
 */
const tablesSize = Effect.fnUntraced(function* (files: { readonly [key: string]: string }) {
  const root = yield* projectOf(files);

  const { sizes } = yield* bundleBrowserEntries({
    define: {},
    entries: BROWSER_ENTRIES,
    keptOut: [],
    root,
  });

  return sizes['tables.ts'] ?? 0;
});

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

  it.effect('measures the final code of every module the bundle holds, by its name', () => {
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

  it.effect('measures a module after tree shaking, so a top-level statement the bundler drops shrinks it', () => {
    return Effect.gen(function* () {
      const dropped = yield* tablesSize(DROPPED_TABLE_PROJECT);
      const kept = yield* tablesSize(KEPT_TABLE_PROJECT);

      assert.isAbove(kept - dropped, 'A_TABLE_OF_SOME_LENGTH_THAT_THE_BUNDLE_MEASURES'.length);
    });
  });

  it.effect('builds the page entries unminified, under the names and on the lines of their source, and names the module each line starts in, none for a line no module wrote', () => {
    return Effect.gen(function* () {
      const root = yield* projectOf(KEPT_TABLE_PROJECT);

      const files = yield* bundleUnminifiedEntries({
        define: {},
        entries: BROWSER_ENTRIES,
        root,
      });

      const lines = yield* Effect.forEach(
        chunksOf(files),
        (chunk) => {
          return Effect.map(lineModules(chunk, root), (modules) => {
            return Array.zip(String.split(chunk.code, '\n'), modules);
          });
        },
        {
          concurrency: 1,
        },
      );

      const named = Array.map(Array.flatten(lines), ([line, module]) => {
        return `${Option.getOrElse(module, Function.constant('-'))} ${line}`;
      });

      assert.include(named, 'hydrate.ts document.title = "used" + Object.keys({ make: (entries) => {');
      assert.include(named, 'lookup-table.ts \treturn entries;');
      assert.include(named, 'document.ts var page = 1;');
      assert.include(named, '- export { page };');
    });
  });

  it.effect('fails naming a chunk without a source map, whose modules it could not measure', () => {
    return Effect.gen(function* () {
      const root = yield* projectOf(BROWSER_PROJECT);

      const { files } = yield* bundleBrowserEntries({
        define: {},
        entries: BROWSER_ENTRIES,
        keptOut: [],
        root,
      });

      const unmapped = Array.map(files, (file) => {
        if (file.type !== 'chunk') {
          return file;
        }

        return {
          ...file,
          map: null,
        };
      });

      const failure = yield* Effect.flip(moduleSizes(unmapped, root));

      assert.strictEqual(failure._tag, 'ChunkWithoutSourceMap');
      assert.include(failure.message, 'has no source map');
    });
  });
});
