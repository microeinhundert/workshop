import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { firstRequest } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Array, ConfigProvider, Effect, Option, Result, String } from 'effect';
import { Url } from 'effect/http';

import { ANONYMOUS, germanyFetch, germanyPage, openverseProviderOn } from '#tests/helpers/openverse-search.ts';

layer(NodeServices.layer)('Openverse provider evidence', (it) => {
  it.effect('writes the alternatives of a scene search as Openverse reads them, with |', () => {
    return Effect.gen(function* () {
      const fetch = yield* germanyFetch(String.trim);
      const provider = yield* openverseProviderOn(fetch);

      yield* provider
        .search({
          continuation: Option.none(),
          query: 'Germany ("Strand" OR "beach")',
        })
        .pipe(Effect.provideService(ConfigProvider.ConfigProvider, ANONYMOUS));

      assert.strictEqual(Result.getOrThrow(Url.fromString(firstRequest(fetch).url)).searchParams.get('q'), 'Germany ("Strand" | "beach")');
    });
  });

  it.effect('reads the setting of an image from its tags as inferred evidence', () => {
    return Effect.gen(function* () {
      const page = yield* germanyPage(String.replaceAll('"name": "landscape"', '"name": "kitchen"'));
      const first = yield* Effect.fromOption(Array.head(page.candidates));

      assert.deepStrictEqual(first.setting, {
        reasons: ['Tag: kitchen'],
        status: 'indoor',
      });
    });
  });

  it.effect('leaves the setting and the location unknown for an image without tags', () => {
    return Effect.gen(function* () {
      const page = yield* germanyPage(String.replace(/"tags": \[[^\]]*\]/u, '"tags": []'));
      const first = yield* Effect.fromOption(Array.head(page.candidates));

      assert.deepStrictEqual(
        [first.setting, first.location],
        [
          {
            reasons: [],
            status: 'unknown',
          },
          {
            evidence: 'unknown',
          },
        ],
      );
    });
  });

  it.effect('drops the CirrusSearch coordinate keyword, which Openverse cannot read', () => {
    return Effect.gen(function* () {
      const fetch = yield* germanyFetch(String.trim);
      const provider = yield* openverseProviderOn(fetch);

      yield* provider
        .search({
          continuation: Option.none(),
          query: 'Mainz nearcoord:11km,49.98,8.275 "Wein"',
        })
        .pipe(Effect.provideService(ConfigProvider.ConfigProvider, ANONYMOUS));

      assert.strictEqual(Result.getOrThrow(Url.fromString(firstRequest(fetch).url)).searchParams.get('q'), 'Mainz "Wein"');
    });
  });
});
