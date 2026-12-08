import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { scriptedFetch } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, ConfigProvider, Effect, Option, pipe, String } from 'effect';

import { snapshotDetail } from '#src/shared/lib/snapshot-detail.ts';
import { searchSnapshots } from '#src/shared/lib/snapshot-search.ts';
import { ProviderNotConfigured, ProviderUnavailable } from '#src/shared/model/snapshot-failures.ts';
import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import { ProviderStatusSchema, type SnapshotPage } from '#src/shared/model/snapshot-page.ts';
import { answer } from '#tests/helpers/commons-fixtures.ts';
import { FLICKR_FAILURES, FLICKR_ON, flickrAnswers, flickrFetch, flickrProviderOn, NO_KEY } from '#tests/helpers/flickr-search.ts';
import { eligible, FIRST_PAGE, idsOf, onTestDay, providerAnswering, withProviders } from '#tests/helpers/snapshot-providers.ts';

/**
 * The status of the Flickr provider in a page's scan.
 */
const flickrStatusOf = (page: SnapshotPage) => {
  return pipe(
    Array.findFirst(page.scan.providers, (scan) => {
      return scan.provider === 'flickr';
    }),
    Option.map((scan) => {
      return scan.status;
    }),
  );
};

layer(NodeServices.layer)('Snapshot search with the Flickr provider', (it) => {
  it.effect('works on the other providers, shows the configuration issue and makes no Flickr request while the adapter is off', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const answers = yield* flickrAnswers();
      const fetch = flickrFetch(answers);
      const flickr = yield* flickrProviderOn(fetch);
      const commons = yield* providerAnswering(eligible(1, 3), Option.none());

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(commons.provider, flickr), Effect.provideService(ConfigProvider.ConfigProvider, NO_KEY));

      assert.strictEqual(idsOf(page.snapshots).length, 3);
      assert.strictEqual(recordedCalls(fetch).length, 0);

      deepStrictEqual(
        flickrStatusOf(page),
        Option.some(
          ProviderStatusSchema.cases.Failed.make({
            message: 'Flickr is off in this Studio, so its photographs are not searched.',
            reason: ProviderNotConfigured.make(),
          }),
        ),
      );
    });
  });

  it.effect('keeps the other providers’ results when Flickr refuses the key', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const answers = yield* flickrAnswers();

      const fetch = flickrFetch({
        ...answers,
        'flickr.photos.search': FLICKR_FAILURES.invalidKey,
      });

      const flickr = yield* flickrProviderOn(fetch);
      const commons = yield* providerAnswering(eligible(1, 3), Option.none());

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(commons.provider, flickr), Effect.provideService(ConfigProvider.ConfigProvider, FLICKR_ON));

      assert.strictEqual(page.snapshots.length, 3);

      deepStrictEqual(
        flickrStatusOf(page),
        Option.some(
          ProviderStatusSchema.cases.Failed.make({
            message: 'Flickr refused this Studio’s access, so its photographs are not searched.',
            reason: ProviderNotConfigured.make(),
          }),
        ),
      );
    });
  });

  it.effect('keeps the other providers’ results when Flickr is down', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const flickr = yield* flickrProviderOn(scriptedFetch(answer('', 503)));
      const commons = yield* providerAnswering(eligible(1, 3), Option.none());

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(commons.provider, flickr), Effect.provideService(ConfigProvider.ConfigProvider, FLICKR_ON));

      assert.strictEqual(page.snapshots.length, 3);

      deepStrictEqual(
        flickrStatusOf(page),
        Option.some(
          ProviderStatusSchema.cases.Failed.make({
            message: 'Flickr answered with status 503',
            reason: ProviderUnavailable.make(),
          }),
        ),
      );
    });
  });

  it.effect('holds the date-precision rules over Flickr’s photographs: a month across the window’s edge, a flagged date and a licence it cannot classify never pass', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const answers = yield* flickrAnswers();
      const search = pipe(answers['flickr.photos.search'], String.replace('2025-06-01 00:00:00', '2021-11-01 00:00:00'));

      const flickr = yield* flickrProviderOn(
        flickrFetch({
          ...answers,
          'flickr.photos.search': search,
        }),
      );

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(flickr), Effect.provideService(ConfigProvider.ConfigProvider, FLICKR_ON));

      assert.deepStrictEqual(idsOf(page.snapshots), [SnapshotIdSchema.make('flickr:53000000001')]);
    });
  });

  it.effect('routes the detail of a flickr: id to the Flickr provider', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const answers = yield* flickrAnswers();
      const flickr = yield* flickrProviderOn(flickrFetch(answers));

      const detail = yield* snapshotDetail(SnapshotIdSchema.make('flickr:53000000001')).pipe(withProviders(flickr), Effect.provideService(ConfigProvider.ConfigProvider, FLICKR_ON));

      assert.strictEqual(detail.provider, 'flickr');
    });
  });
});
