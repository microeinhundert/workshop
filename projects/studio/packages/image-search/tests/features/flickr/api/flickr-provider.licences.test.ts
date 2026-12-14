import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { formParameters, scriptedFetch } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, Duration, Effect, Exit, Fiber, MutableRef, Option } from 'effect';
import { TestClock } from 'effect/testing';

import type { SnapshotProviderPort } from '#src/shared/model/snapshot-provider.ts';
import { answer } from '#tests/helpers/commons-fixtures.ts';
import { FLICKR_ON, flickrAnswers, flickrFetch, flickrProviderOn, sentTo } from '#tests/helpers/flickr-search.ts';
import { onTestDay } from '#tests/helpers/snapshot-providers.ts';

/**
 * The Flickr method that lists the licences.
 */
const LICENCES_METHOD = 'flickr.photos.licenses.getInfo';

/**
 * A `fetch` whose first request for the licence list never answers; every later one, and every other method, does.
 */
const hungOnce = Effect.fnUntraced(function* () {
  const answers = yield* flickrAnswers();
  const answering = flickrFetch(answers);
  const hasHung = MutableRef.make(false);

  return scriptedFetch((input, init) => {
    if (formParameters(init?.body).method === LICENCES_METHOD && !MutableRef.getAndSet(hasHung, true)) {
      return Promise.withResolvers<Response>().promise;
    }

    return answering.run(input, init);
  });
});

/**
 * The first page of `Germany` from a provider that is on.
 */
const germanyFrom = (provider: SnapshotProviderPort) => {
  return provider
    .search({
      continuation: Option.none(),
      query: 'Germany',
    })
    .pipe(Effect.provideService(ConfigProvider.ConfigProvider, FLICKR_ON));
};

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

  it.effect('asks again once a hung licence request ran out of time, though searches overlapped it throughout', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const fetch = yield* hungOnce();
      const provider = yield* flickrProviderOn(fetch);
      const search = germanyFrom(provider);

      const first = yield* Effect.forkChild(search, {
        startImmediately: true,
      });

      yield* TestClock.adjust(Duration.seconds(9));

      const second = yield* Effect.forkChild(search, {
        startImmediately: true,
      });

      yield* TestClock.adjust(Duration.seconds(9));

      const third = yield* Effect.forkChild(search, {
        startImmediately: true,
      });

      const asked = sentTo(fetch, LICENCES_METHOD).length;
      assert.strictEqual(asked, 2);
      const page = yield* Fiber.join(third);

      const failures = yield* Effect.forEach([first, second], Fiber.await, {
        concurrency: 1,
      });

      assert.deepStrictEqual([Array.isReadonlyArrayNonEmpty(page.candidates), Array.every(failures, Exit.isFailure)], [true, true]);
    });
  });

  it.effect('asks again after every search waiting for a hung licence request left', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const fetch = yield* hungOnce();
      const provider = yield* flickrProviderOn(fetch);
      const search = germanyFrom(provider);

      const first = yield* Effect.forkChild(search, {
        startImmediately: true,
      });

      yield* Fiber.interrupt(first);
      const page = yield* search;

      assert.deepStrictEqual([sentTo(fetch, LICENCES_METHOD).length, Array.isReadonlyArrayNonEmpty(page.candidates)], [2, true]);
    });
  });
});
