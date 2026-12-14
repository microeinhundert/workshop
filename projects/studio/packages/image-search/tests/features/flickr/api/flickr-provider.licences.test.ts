import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { formParameters, scriptedFetch } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, Effect, Fiber, Option } from 'effect';

import { answer } from '#tests/helpers/commons-fixtures.ts';
import { FLICKR_ON, flickrAnswers, flickrFetch, flickrProviderOn, sentTo } from '#tests/helpers/flickr-search.ts';
import { onTestDay } from '#tests/helpers/snapshot-providers.ts';

/**
 * The Flickr method that lists the licences.
 */
const LICENCES_METHOD = 'flickr.photos.licenses.getInfo';

layer(NodeServices.layer)('Flickr provider licence list', (it) => {
  it.effect('gives a second search the licence list a first search asked for and then left', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const answers = yield* flickrAnswers();
      const answered = flickrFetch(answers);
      const listed = Promise.withResolvers<Response>();

      const fetch = scriptedFetch((input, init) => {
        if (formParameters(init?.body).method === LICENCES_METHOD) {
          return listed.promise;
        }

        return answered.run(input, init);
      });

      const provider = yield* flickrProviderOn(fetch);

      const search = provider
        .search({
          continuation: Option.none(),
          query: 'Germany',
        })
        .pipe(Effect.provideService(ConfigProvider.ConfigProvider, FLICKR_ON));

      const first = yield* Effect.forkChild(search, {
        startImmediately: true,
      });

      const second = yield* Effect.forkChild(search, {
        startImmediately: true,
      });

      yield* Fiber.interrupt(first);
      const licences = yield* Effect.promise(answer(answers[LICENCES_METHOD], 200));
      listed.resolve(licences);
      const page = yield* Fiber.join(second);

      assert.deepStrictEqual([sentTo(fetch, LICENCES_METHOD).length, Array.isReadonlyArrayNonEmpty(page.candidates)], [1, true]);
    });
  });
});
