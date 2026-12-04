import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { buildHash, decodeResourceAddresses } from '#src/features/capture/model/page-build.ts';

/**
 * Origin of the Site in the loaded addresses.
 */
const ORIGIN = 'http://localhost:5173';

/**
 * The addresses a page loaded, as `readResources` returns them from the page, with no entry script.
 */
const RESOURCES_JSON = [`${ORIGIN}/assets/shared-D8CKAVSu.js?v=Other123`, `${ORIGIN}/assets/studio-ZyXw9876.css`, 'https://cdn.example/assets/hydrate.js?v=Foreign1'];

describe('Page build', () => {
  it.effect("reads the build hash from the v parameter of the Site's entry script, wherever it stands in the query", () => {
    return Effect.gen(function* () {
      const addresses = yield* decodeResourceAddresses(RESOURCES_JSON);

      assert.deepStrictEqual(buildHash(addresses, ORIGIN), Option.none());
      assert.deepStrictEqual(buildHash([...addresses, `${ORIGIN}/assets/hydrate.js?lang=de&v=AbCd1234#top`], ORIGIN), Option.some('AbCd1234'));
    });
  });

  it.effect('refuses what is not a list of addresses', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(decodeResourceAddresses([{ name: 'x' }]));

      assert.strictEqual(failure._tag, 'SchemaError');
    });
  });
});
