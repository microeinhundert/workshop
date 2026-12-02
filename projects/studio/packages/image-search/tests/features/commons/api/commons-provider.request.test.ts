import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { firstRequest } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Effect, Option, String } from 'effect';
import { Url } from 'effect/http';

import { biergartenFetch, CONFIGURED, searchThrough } from '#tests/helpers/commons-search.ts';

/**
 * The parameters of the first request a scripted `fetch` saw.
 */
const parametersOf = Effect.fnUntraced(function* (text: string) {
  const url = yield* Effect.fromResult(Url.fromString(text));

  return url.searchParams;
});

layer(NodeServices.layer)('Commons provider requests', (it) => {
  it.effect('asks for the file information and the coordinates in the same batch', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.trim);

      yield* searchThrough(fetch, CONFIGURED);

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
