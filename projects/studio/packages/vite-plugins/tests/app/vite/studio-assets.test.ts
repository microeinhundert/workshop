import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Option, Record, Result } from 'effect';

import { BROWSER_PROJECT } from '#tests/helpers/browser-projects.ts';
import { editFile, importStudioAssets, resolvedId, ROOMY_WIDGET_BUDGET, studioAssetsServer } from '#tests/helpers/studio-assets-servers.ts';

layer(NodeServices.layer)('Studio assets plugin', (it) => {
  it.effect('serves a stylesheet and a hydrate entry from the browser build', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(BROWSER_PROJECT);

      const assets = yield* importStudioAssets(served);

      assert.match(String(assets.stylesheet), /^studio-[\w-]+\.css$/u);
      assert.include(String(assets.browserHydrate), 'shared-');
    });
  });

  it.effect('serves the widget as a script and a stylesheet of text, apart from the page files', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(BROWSER_PROJECT);

      const assets = yield* importStudioAssets(served);

      assert.include(String(assets.widgetScript), 'hello');
      assert.match(String(assets.widgetStylesheet), /\.card_[\da-f]{6}/u);
      assert.notInclude(String(assets.widgetStylesheet), 'page_');
      assert.notInclude(String(assets.stylesheet), 'card');
    });
  });

  it.effect('reloads the module when an edit reaches a module only the widget was built from', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(BROWSER_PROJECT);

      yield* importStudioAssets(served);
      yield* editFile(served, 'widget.module.css', '.card {\n  color: green;\n}\n');
      yield* importStudioAssets(served);

      assert.strictEqual(served.loads(), 2);
    });
  });

  it.effect('versions the assets by a 16-digit content hash', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(BROWSER_PROJECT);

      const assets = yield* importStudioAssets(served);

      assert.match(String(assets.assetVersion), /^[\da-f]{16}$/u);
    });
  });

  it.effect('resolves only its own module id', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(BROWSER_PROJECT);

      const own = yield* resolvedId(served, 'studio:assets');
      const other = yield* resolvedId(served, 'studio:other');

      assert.deepStrictEqual(own, Option.some('\0studio:assets'));
      assert.deepStrictEqual(other, Option.none());
    });
  });

  it.effect('reloads the module when an edit reaches a module the bundle was built from', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(BROWSER_PROJECT);

      yield* importStudioAssets(served);
      yield* editFile(served, 'greeting.ts', '// edited\n');
      yield* importStudioAssets(served);

      assert.strictEqual(served.loads(), 2);
    });
  });

  it.effect('keeps the module when the edited file is not part of the bundle', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(BROWSER_PROJECT);

      yield* importStudioAssets(served);
      yield* editFile(served, 'unrelated.ts', '// edited\n');
      yield* importStudioAssets(served);

      assert.strictEqual(served.loads(), 1);
    });
  });

  it.effect('fails to load when a browser entry does not exist', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer({});

      const result = yield* Effect.result(importStudioAssets(served));

      assert.isTrue(Result.isFailure(result));
    });
  });

  it.effect('names the sizes and the budget when the widget script is larger than its raw budget', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(
        BROWSER_PROJECT,
        {},
        {
          widgetBudget: {
            ...ROOMY_WIDGET_BUDGET,
            rawBytes: 1,
          },
        },
      );

      const failure = yield* Effect.flip(importStudioAssets(served));

      assert.match(failure.message, /The widget script is \d+ bytes \(\d+ gzipped\), over its budget of 1 \(100000 gzipped\)/u);
    });
  });

  it.effect('names the sizes and the budget when the widget script is larger than its gzipped budget', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(
        BROWSER_PROJECT,
        {},
        {
          widgetBudget: {
            ...ROOMY_WIDGET_BUDGET,
            gzipBytes: 1,
          },
        },
      );

      const failure = yield* Effect.flip(importStudioAssets(served));

      assert.match(failure.message, /The widget script is \d+ bytes \(\d+ gzipped\), over its budget of 100000 \(1 gzipped\)/u);
    });
  });

  it.effect('compiles again after a failed compile once a script is edited', () => {
    return Effect.gen(function* () {
      const { 'greeting.ts': _greeting, ...broken } = BROWSER_PROJECT;
      const served = yield* studioAssetsServer(broken);

      yield* Effect.result(importStudioAssets(served));
      yield* editFile(served, 'greeting.ts', BROWSER_PROJECT['greeting.ts']);

      const assets = yield* importStudioAssets(served);

      assert.match(String(assets.stylesheet), /^studio-[\w-]+\.css$/u);
    });
  });

  it.effect('builds the browser bundle with the DevTools defines of the project config', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(
        {
          ...BROWSER_PROJECT,
          'hydrate.ts': 'export const devTools = import.meta.env.STUDIO_DEVTOOLS;\n',
        },
        {
          'import.meta.env.STUDIO_DEVTOOLS': '"true"',
        },
      );

      const assets = yield* importStudioAssets(served);

      assert.include(String(assets.browserHydrate), 'true');
      assert.notInclude(String(assets.browserHydrate), 'import.meta.env');
    });
  });

  it.effect('refuses a page bundle that holds a module kept out of it before the widget build starts', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(
        Record.remove(BROWSER_PROJECT, 'widget.ts'),
        {},
        {
          keptOut: [
            {
              module: 'greeting.ts',
              reason: 'greet on the server',
            },
          ],
        },
      );

      const result = yield* Effect.flip(importStudioAssets(served));

      assert.include(result.message, 'greeting.ts: greet on the server');
    });
  });

  it.effect('fails to load when the bundle holds a module kept out of it, naming it with its reason', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(
        BROWSER_PROJECT,
        {},
        {
          keptOut: [
            {
              module: 'greeting.ts',
              reason: 'greet on the server',
            },
          ],
        },
      );

      const result = yield* Effect.flip(importStudioAssets(served));

      assert.include(result.message, 'greeting.ts: greet on the server');
    });
  });

  it.effect('loads nothing for another module id', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(BROWSER_PROJECT);

      const loaded = yield* Effect.promise(() => {
        return served.server.pluginContainer.load('studio:other');
      });

      assert.isNull(loaded);
    });
  });
});
