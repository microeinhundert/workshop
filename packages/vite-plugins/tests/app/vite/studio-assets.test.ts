import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Layer, Option, Record, Result, Schema } from 'effect';
import { FetchHttpClient } from 'effect/http';

import { BROWSER_PROJECT } from '#tests/helpers/browser-projects.ts';
import { editFile, importStudioAssets, requestBundleModules, resolvedId, studioAssetsServer } from '#tests/helpers/studio-assets-servers.ts';

/**
 * Reads the size of every module of a bundle, by its name, from the JSON the dev server answers with.
 */
const decodeModuleSizes = Schema.decodeUnknownEffect(Schema.Record(Schema.String, Schema.Finite));

layer(Layer.merge(NodeServices.layer, FetchHttpClient.layer))('Studio assets plugin', (it) => {
  it.effect('serves a stylesheet and a hydrate entry from the browser build', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(BROWSER_PROJECT);

      const assets = yield* importStudioAssets(served);

      assert.match(String(assets.stylesheet), /^studio-[\w-]+\.css$/u);
      assert.include(String(assets.browserHydrate), 'shared-');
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

  it.effect('fails to load when the bundle holds a module kept out of it, naming it with its reason', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(BROWSER_PROJECT, {}, [
        {
          module: 'greeting.ts',
          reason: 'greet on the server',
        },
      ]);

      const result = yield* Effect.flip(importStudioAssets(served));

      assert.include(result.message, 'greeting.ts: greet on the server');
    });
  });

  it.effect('serves the size of every module of the last bundle, by its name', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(BROWSER_PROJECT);

      yield* importStudioAssets(served);

      const response = yield* requestBundleModules(served);
      const sizes = yield* Effect.flatMap(response.json, decodeModuleSizes);

      assert.strictEqual(response.status, 200);
      assert.includeMembers(Record.keys(sizes), ['greeting.ts', 'hydrate.ts']);
    });
  });

  it.effect('stops serving the module sizes once a compile fails on a module kept out of the bundle', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(BROWSER_PROJECT, {}, [
        {
          module: 'heavy.ts',
          reason: 'too heavy',
        },
      ]);

      yield* importStudioAssets(served);
      yield* editFile(served, 'heavy.ts', "export const heavy = 'heavy';\n");
      yield* editFile(served, 'greeting.ts', "export { heavy as greeting } from './heavy.ts';\n");
      yield* Effect.flip(importStudioAssets(served));

      const response = yield* requestBundleModules(served);

      assert.strictEqual(response.status, 404);
    });
  });

  it.effect('answers that no bundle is compiled yet before the first compile', () => {
    return Effect.gen(function* () {
      const served = yield* studioAssetsServer(BROWSER_PROJECT);

      const response = yield* requestBundleModules(served);

      assert.strictEqual(response.status, 404);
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
