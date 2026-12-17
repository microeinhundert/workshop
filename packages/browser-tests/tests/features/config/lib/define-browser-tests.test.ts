import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, pipe, Struct } from 'effect';

import { browserTestsConfigOf, defineBrowserTests } from '#src/features/config/lib/define-browser-tests.ts';

layer(NodeServices.layer)('defineBrowserTests', (it) => {
  it.effect('builds the configuration for the machine it runs on', () => {
    return Effect.gen(function* () {
      const config = yield* browserTestsConfigOf({
        url: 'http://localhost:8787',
      });

      assert.strictEqual(config.use?.baseURL, 'http://localhost:8787');
      assert.isDefined(config.use?.launchOptions);
    });
  });

  it.effect('gives a configuration file the same configuration as a promise', () => {
    return Effect.gen(function* () {
      const config = yield* Effect.promise(() => {
        return defineBrowserTests({
          url: 'http://localhost:8787',
          viewports: [390],
        });
      });

      assert.deepStrictEqual(pipe(config.projects, Option.fromNullishOr, Option.getOrThrow, Array.map(Struct.get('name'))), ['390px']);
    });
  });
});
