import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { firstRequest } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { Effect, Option, String } from 'effect';
import { Url } from 'effect/http';

import { biergartenFetch, CONFIGURED, searchAreaThrough, searchThrough } from '#tests/helpers/commons-search.ts';

/**
 * The box of a shortcut.
 */
const MAINZ = {
  east: 8.4,
  north: 50.03,
  south: 49.93,
  west: 8.15,
};

/**
 * The parameters of the first request a scripted `fetch` saw.
 */
const parametersOf = Effect.fnUntraced(function* (text: string) {
  const url = yield* Effect.fromResult(Url.fromString(text));

  return url.searchParams;
});

layer(NodeServices.layer)('Commons provider areas', (it) => {
  it.effect('pushes the box of a shortcut to Commons as a geosearch of the file namespace', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.trim);

      yield* searchAreaThrough(fetch, MAINZ);

      const parameters = yield* parametersOf(firstRequest(fetch).url);

      assert.deepStrictEqual([parameters.get('generator'), parameters.get('ggsbbox'), parameters.get('ggsnamespace'), parameters.get('ggsprimary'), parameters.get('gsrsearch')], ['geosearch', '50.03|8.15|49.93|8.4', '6', 'all', null]);
    });
  });

  it.effect('asks for the file information in the same batch, geosearch or not', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.trim);

      yield* searchAreaThrough(fetch, MAINZ);

      const parameters = yield* parametersOf(firstRequest(fetch).url);

      assert.deepStrictEqual([parameters.get('prop'), parameters.get('coprimary')], ['imageinfo|coordinates', 'all']);
    });
  });

  it.effect('searches the words, with the coordinates of each file, when no area is asked for', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.trim);

      yield* searchThrough(fetch, CONFIGURED, Option.none());

      const parameters = yield* parametersOf(firstRequest(fetch).url);

      assert.deepStrictEqual([parameters.get('generator'), parameters.get('prop'), parameters.get('coprop')], ['search', 'imageinfo|coordinates', 'globe|name|type']);
    });
  });
});
