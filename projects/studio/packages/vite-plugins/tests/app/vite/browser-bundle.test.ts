import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, Result } from 'effect';

import { bundleBrowserEntries, bundleWidgetEntry, type KeptOutModule } from '#src/app/vite/browser-bundle.ts';
import { BROWSER_ENTRIES, builtBrowserProject, builtWidgetProject, projectOf, WIDGET_ENTRY } from '#tests/helpers/browser-projects.ts';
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

/**
 * A project whose `hydrate` entry reads one export of a module that also builds a table nothing reads, with a
 * `LookupTable.make` whose body has a side effect, as the bundler sees an imported constructor it cannot look into.
 */
const UNUSED_TABLE_PROJECT = {
  'document.ts': 'export const page = 1;\n',
  'hydrate.ts': "import { used } from './tables.ts';\n\ndocument.title = used;\n",
  'lookup-table.ts': "export const LookupTable = {\n  make: <Entries>(entries: Entries): Entries => {\n    globalThis.dispatchEvent(new Event('made'));\n\n    return entries;\n  },\n};\n",
  'tables.ts': "import { LookupTable } from './lookup-table.ts';\n\nexport const used = 'used';\n\nexport const unused = LookupTable.make({\n  marker: 'UNUSED_TABLE',\n});\n",
};

/**
 * A project whose `hydrate` entry reads one export of a module that also builds a schema nothing reads, with
 * `Schema.Struct` of a dependency that exports its `Schema` module as a namespace, as `effect` does: the bundler
 * resolves the call to the module's own `Struct`, whose body has a side effect.
 */
const UNUSED_SCHEMA_PROJECT = {
  'document.ts': 'export const page = 1;\n',
  'hydrate.ts': "import { used } from './schemas.ts';\n\ndocument.title = used;\n",
  'node_modules/schema-kit/index.js': "export * as Schema from './schema.js';\n",
  'node_modules/schema-kit/package.json': '{ "name": "schema-kit", "type": "module", "main": "index.js" }\n',
  'node_modules/schema-kit/schema.js': "export function Struct(fields) {\n  globalThis.dispatchEvent(new Event('made'));\n\n  return fields;\n}\n",
  'schemas.ts': "import { Schema } from 'schema-kit';\n\nexport const used = 'used';\n\nexport const unused = Schema.Struct({\n  marker: 'UNUSED_SCHEMA',\n});\n",
};

/**
 * A project whose `hydrate` entry uses a module of its own and one of a dependency in `node_modules`.
 */
const HEAVY_MODULE_PROJECT = {
  'document.ts': 'export const page = 1;\n',
  'heavy.ts': "export const heavy = (text: string): string => {\n  return text.concat(' is heavy');\n};\n",
  'hydrate.ts': "import { label } from 'sizes';\n\nimport { heavy } from './heavy.ts';\n\ndocument.title = heavy(label(document.title));\n",
  'node_modules/sizes/index.js': 'export const label = (text) => {\n  return text.toUpperCase();\n};\n',
  'node_modules/sizes/package.json': '{ "name": "sizes", "type": "module", "main": "index.js" }\n',
};

/**
 * Builds a project's browser entries with the given modules kept out of the bundle, and returns the failure, if any.
 */
const keptOutFailure = Effect.fn('keptOutFailure')(function* (files: { readonly [key: string]: string }, keptOut: readonly KeptOutModule[]) {
  const root = yield* projectOf(files);

  const result = yield* Effect.result(
    bundleBrowserEntries({
      define: {},
      entries: BROWSER_ENTRIES,
      keptOut,
      root,
    }),
  );

  return Result.getFailure(result);
});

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

  it.effect('serves no source map from the page or the widget build, neither as a file nor named in the code of a chunk', () => {
    return Effect.gen(function* () {
      const page = yield* builtBrowserProject;
      const widget = yield* builtWidgetProject;
      const files = [...page, ...widget];

      const names = Array.map(files, ({ fileName }) => {
        return fileName;
      });

      const code = Array.map(chunksOf(files), ({ code: chunkCode }) => {
        return chunkCode;
      });

      assert.notInclude(Array.join(names, ','), '.map');
      assert.notInclude(Array.join(code, '\n'), 'sourceMappingURL');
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

      const { files } = yield* bundleBrowserEntries({
        define: {},
        entries: BROWSER_ENTRIES,
        keptOut: [],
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

  it.effect('drops a table a pure constructor builds that nothing reads', () => {
    return Effect.gen(function* () {
      const root = yield* projectOf(UNUSED_TABLE_PROJECT);

      const { files } = yield* bundleBrowserEntries({
        define: {},
        entries: BROWSER_ENTRIES,
        keptOut: [],
        root,
      });

      const code = Array.join(
        Array.map(chunksOf(files), ({ code: chunkCode }) => {
          return chunkCode;
        }),
        '\n',
      );

      assert.include(code, 'used');
      assert.notInclude(code, 'UNUSED_TABLE');
    });
  });

  it.effect('drops a schema a pure constructor of a namespace module builds that nothing reads, under the name the bundler resolves it to', () => {
    return Effect.gen(function* () {
      const root = yield* projectOf(UNUSED_SCHEMA_PROJECT);

      const { files } = yield* bundleBrowserEntries({
        define: {},
        entries: BROWSER_ENTRIES,
        keptOut: [],
        root,
      });

      const code = Array.join(
        Array.map(chunksOf(files), ({ code: chunkCode }) => {
          return chunkCode;
        }),
        '\n',
      );

      assert.include(code, 'used');
      assert.notInclude(code, 'UNUSED_SCHEMA');
    });
  });

  it.effect('fails naming a module of the project kept out of the bundle, with its reason', () => {
    return Effect.gen(function* () {
      const failure = yield* keptOutFailure(HEAVY_MODULE_PROJECT, [
        {
          module: 'heavy.ts',
          reason: 'it is too heavy',
        },
      ]);

      assert.isTrue(Option.isSome(failure));
      assert.include(Option.getOrThrow(failure).message, 'heavy.ts: it is too heavy');
    });
  });

  it.effect('fails naming a module of a dependency kept out of the bundle by its path below node_modules', () => {
    return Effect.gen(function* () {
      const failure = yield* keptOutFailure(HEAVY_MODULE_PROJECT, [
        {
          module: 'sizes/index.js',
          reason: 'label sizes by hand',
        },
      ]);

      assert.include(Option.getOrThrow(failure).message, 'sizes/index.js: label sizes by hand');
    });
  });

  it.effect('builds when no module kept out is bundled', () => {
    return Effect.gen(function* () {
      const failure = yield* keptOutFailure(HEAVY_MODULE_PROJECT, [
        {
          module: 'light.ts',
          reason: 'never imported',
        },
      ]);

      assert.isTrue(Option.isNone(failure));
    });
  });

  it.effect('builds the widget entry to one script with its dynamic imports inlined', () => {
    return Effect.gen(function* () {
      const files = yield* builtWidgetProject;

      assert.deepStrictEqual(entryNames(files), ['widget.js']);
      assert.deepStrictEqual(sharedNames(files), []);
      assert.include(Array.join(codeOf(files, 'widget.js'), ''), 'hello');
    });
  });

  it.effect('gives the widget a stylesheet of its own with the scoped class names of its CSS modules', () => {
    return Effect.gen(function* () {
      const files = yield* builtWidgetProject;

      const stylesheets = Array.map(assetsOf(files), (asset) => {
        return String(asset.source);
      });

      assert.match(Array.join(stylesheets, ''), /\.card_[\da-f]{6}/u);
      assert.notInclude(Array.join(stylesheets, ''), 'page_');
    });
  });

  it.effect('fails naming a module kept out of the browser bundle that the widget holds, with its reason', () => {
    return Effect.gen(function* () {
      const root = yield* projectOf({
        ...HEAVY_MODULE_PROJECT,
        'widget.ts': HEAVY_MODULE_PROJECT['hydrate.ts'],
      });

      const failure = yield* Effect.flip(
        bundleWidgetEntry({
          define: {},
          entries: WIDGET_ENTRY,
          keptOut: [
            {
              module: 'heavy.ts',
              reason: 'it is too heavy',
            },
          ],
          root,
        }),
      );

      assert.include(failure.message, 'heavy.ts: it is too heavy');
    });
  });

  it.effect('fails when the widget entry does not exist', () => {
    return Effect.gen(function* () {
      const root = yield* projectOf({});

      const result = yield* Effect.result(
        bundleWidgetEntry({
          define: {},
          entries: WIDGET_ENTRY,
          keptOut: [],
          root,
        }),
      );

      assert.isTrue(Result.isFailure(result));
    });
  });

  it.effect('fails when an entry does not exist', () => {
    return Effect.gen(function* () {
      const root = yield* projectOf({});

      const result = yield* Effect.result(
        bundleBrowserEntries({
          define: {},
          entries: BROWSER_ENTRIES,
          keptOut: [],
          root,
        }),
      );

      assert.isTrue(Result.isFailure(result));
    });
  });
});
