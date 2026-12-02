import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { outboundRedirectPlugin } from '#src/app/vite/outbound-redirect-plugin.ts';

/**
 * The origin the stand-in of these cases answers on.
 */
const STAND_IN_ORIGIN = 'http://127.0.0.1:8799';

/**
 * The name the Worker entry imports the installer by.
 */
const INSTALLER_NAME = 'virtual:browser-tests/outbound-redirects';

describe('Outbound redirect plugin', () => {
  it.effect('applies to the Worker environment only', () => {
    return Effect.gen(function* () {
      const plugin = yield* outboundRedirectPlugin(STAND_IN_ORIGIN);

      assert.isTrue(
        plugin.applyToEnvironment({
          name: 'server',
        }),
      );
      assert.isFalse(
        plugin.applyToEnvironment({
          name: 'client',
        }),
      );
    });
  });

  it.effect('resolves the installer and loads it with the stand-in origin, leaving every other module to Vite', () => {
    return Effect.gen(function* () {
      const plugin = yield* outboundRedirectPlugin(STAND_IN_ORIGIN);
      const id = plugin.resolveId(INSTALLER_NAME);

      assert.isNotNull(id);
      assert.isNull(plugin.resolveId('./app.ts'));
      assert.isNull(plugin.load('./app.ts'));
      assert.include(plugin.load(id ?? '') ?? '', `"standInOrigin":"${STAND_IN_ORIGIN}"`);
      assert.include(plugin.load(id ?? '') ?? '', 'globalThis.fetch = redirectedFetch(globalThis.fetch, ');
    });
  });

  it.effect('redirects the Commons and Openverse APIs below their prefixes', () => {
    return Effect.gen(function* () {
      const plugin = yield* outboundRedirectPlugin(STAND_IN_ORIGIN);
      const source = plugin.load(plugin.resolveId(INSTALLER_NAME) ?? '') ?? '';

      assert.include(source, '{"hostSuffix":"commons.wikimedia.org","pathPrefix":"/commons"}');
      assert.include(source, '{"hostSuffix":"api.openverse.org","pathPrefix":"/openverse"}');
    });
  });

  it.effect('imports the installer ahead of the Worker entry only', () => {
    return Effect.gen(function* () {
      const plugin = yield* outboundRedirectPlugin(STAND_IN_ORIGIN);

      assert.deepStrictEqual(plugin.transform('export default {};', '/repo/apps/site/src/app/worker.ts'), {
        code: `import "${INSTALLER_NAME}";\nexport default {};`,
        map: null,
      });
      assert.isNull(plugin.transform('export default {};', '/repo/apps/site/src/app/routes.ts'));
    });
  });
});
