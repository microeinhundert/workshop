import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { formParameters, scriptedFetch } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, Effect, Fiber, Option } from 'effect';

import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import { answer } from '#tests/helpers/commons-fixtures.ts';
import { FLICKR_ON, flickrAnswers, flickrFetch, flickrProviderOn, flickrSearchThrough, sentRequests, sentTo, TEST_KEY } from '#tests/helpers/flickr-search.ts';
import { onTestDay } from '#tests/helpers/snapshot-providers.ts';

/**
 * The Flickr method that lists the licences.
 */
const LICENCES_METHOD = 'flickr.photos.licenses.getInfo';

/**
 * The snapshot ids of Flickr photographs by their numbers.
 */
const flickrIds = (...numbers: readonly string[]) => {
  return Array.map(numbers, (number) => {
    return SnapshotIdSchema.make(`flickr:${number}`);
  });
};

/**
 * Searches through a `fetch` that answers with the captured answers, on 28 November 2026.
 */
const searched = Effect.fnUntraced(function* (query: string) {
  yield* onTestDay;
  const answers = yield* flickrAnswers();
  const fetch = flickrFetch(answers);
  const provider = yield* flickrProviderOn(fetch);

  const page = yield* provider
    .search({
      continuation: Option.none(),
      query,
    })
    .pipe(Effect.provideService(ConfigProvider.ConfigProvider, FLICKR_ON));

  return {
    fetch,
    page,
  };
});

layer(NodeServices.layer)('Flickr provider search', (it) => {
  it.effect('names itself flickr', () => {
    return Effect.gen(function* () {
      const provider = yield* flickrProviderOn(flickrFetch({}));

      assert.strictEqual(provider.name, 'flickr');
    });
  });

  it.effect('answers with the readable photographs as snapshots under flickr:<photoId>, counting the unreadable ones', () => {
    return Effect.gen(function* () {
      const { page } = yield* searched('Germany');

      assert.deepStrictEqual(
        Array.map(page.candidates, (snapshot) => {
          return snapshot.id;
        }),
        flickrIds('53000000001', '53000000002', '53000000003', '53000000004'),
      );

      assert.strictEqual(page.unreadable, 2);
    });
  });

  it.effect('reads a photograph into the canonical record: its page, creator, licence, original and preview', () => {
    return Effect.gen(function* () {
      const { page } = yield* searched('Germany');
      assert.deepStrictEqual(page.candidates[0], {
        authenticity: {
          reasons: [],
          status: 'unknown',
        },
        camera: {
          kind: 'unknown',
        },
        captureDate: CaptureDateEvidence.cases.Known.make({
          date: '2025-06-14',
          precision: 'day',
          source: 'description',
        }),
        creator: 'Erika Mustermann',
        id: SnapshotIdSchema.make('flickr:53000000001'),
        licence: {
          kind: 'cc-by',
          name: 'CC BY 2.0',
          url: 'https://creativecommons.org/licenses/by/2.0/',
        },
        location: {
          country: 'DE',
          evidence: 'gps',
          point: {
            lat: 48.137,
            lon: 11.575,
          },
        },
        original: {
          height: 4000,
          mediaType: 'image/jpeg',
          width: 6000,
        },
        provider: 'flickr',
        setting: {
          reasons: ['Tag: street'],
          status: 'outdoor',
        },
        sourceUrl: 'https://www.flickr.com/photos/12345678@N00/53000000001/',
        thumbnail: {
          height: 333,
          url: 'https://live.staticflickr.com/65535/53000000001_abc123.jpg',
          width: 500,
        },
        title: 'Marienplatz in the morning',
      });
    });
  });

  it.effect('never takes the owner tag sooc as proof the photograph is unprocessed', () => {
    return Effect.gen(function* () {
      const { page } = yield* searched('Germany');

      assert.deepStrictEqual(
        Array.map(page.candidates, (snapshot) => {
          return snapshot.authenticity.status;
        }),
        ['unknown', 'unknown', 'unknown', 'unknown'],
      );
    });
  });

  it.effect('reads a taken date of month granularity as a month, so the date-precision rules hold it', () => {
    return Effect.gen(function* () {
      const { page } = yield* searched('Germany');

      assert.deepStrictEqual(
        page.candidates[1]?.captureDate,
        CaptureDateEvidence.cases.Known.make({
          date: '2025-06',
          precision: 'month',
          source: 'description',
        }),
      );
    });
  });

  it.effect('reads a taken date flagged unknown as no capture date, whatever date Flickr fills in', () => {
    return Effect.gen(function* () {
      const { page } = yield* searched('Germany');

      assert.deepStrictEqual(page.candidates[2]?.captureDate, CaptureDateEvidence.cases.Unknown.make({}));
    });
  });

  it.effect('leaves the licence unknown for a photograph Flickr lists as all rights reserved, and titles an untitled one', () => {
    return Effect.gen(function* () {
      const { page } = yield* searched('Germany');

      assert.deepStrictEqual(
        [page.candidates[3]?.licence, page.candidates[3]?.title, page.candidates[3]?.original.mediaType],
        [
          {
            kind: 'unknown',
          },
          'Untitled',
          'image/png',
        ],
      );
    });
  });

  it.effect('continues with the next page number until the last page', () => {
    return Effect.gen(function* () {
      const { page } = yield* searched('Germany');

      assert.deepStrictEqual(
        page.continuation,
        Option.some({
          page: '2',
        }),
      );
    });
  });

  it.effect('asks for photographs only, taken within the capture window, under the licences resolved from Flickr’s list', () => {
    return Effect.gen(function* () {
      const { fetch } = yield* searched('Germany');
      const search = sentTo(fetch, 'flickr.photos.search')[0];

      assert.deepStrictEqual(search?.parameters, {
        api_key: TEST_KEY,
        content_type: '1',
        extras: 'date_taken,geo,license,owner_name,tags,url_m,o_dims,original_format',
        format: 'json',
        license: '4,2,1,5,9,10',
        max_taken_date: '2026-11-28 23:59:59',
        media: 'photos',
        method: 'flickr.photos.search',
        min_taken_date: '2021-11-28 00:00:00',
        nojsoncallback: '1',
        page: '1',
        per_page: '50',
        sort: 'date-taken-desc',
        text: 'Germany',
      });
    });
  });

  it.effect('asks for the area of a place as a bounding box, the scene as tags of which any may match, and the free text as text', () => {
    return Effect.gen(function* () {
      const { fetch } = yield* searched('Munich nearcoord:20km,48.137,11.575 ("Biergarten" OR "Holiday apartment") rain');
      const search = sentTo(fetch, 'flickr.photos.search')[0];

      assert.deepStrictEqual([search?.parameters.bbox, search?.parameters.tags, search?.parameters.tag_mode, search?.parameters.text], ['11.3058,47.9573,11.8442,48.3167', 'biergarten,holidayapartment', 'any', 'Munich rain']);
    });
  });

  it.effect('continues from the page its continuation names', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const answers = yield* flickrAnswers();
      const fetch = flickrFetch(answers);

      yield* flickrSearchThrough(
        fetch,
        FLICKR_ON,
        Option.some({
          page: '3',
        }),
      );

      assert.strictEqual(sentTo(fetch, 'flickr.photos.search')[0]?.parameters.page, '3');
    });
  });

  it.effect('sends the key in a request body only, never in an address', () => {
    return Effect.gen(function* () {
      const { fetch } = yield* searched('Germany');

      assert.isTrue(
        Array.every(sentRequests(fetch), (request) => {
          return request.url === 'https://api.flickr.com/services/rest/' && request.parameters.api_key === TEST_KEY;
        }),
      );
    });
  });

  it.effect('asks for the licence list once, whatever the searches', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const answers = yield* flickrAnswers();
      const fetch = flickrFetch(answers);
      const provider = yield* flickrProviderOn(fetch);

      const search = provider
        .search({
          continuation: Option.none(),
          query: 'Germany',
        })
        .pipe(Effect.provideService(ConfigProvider.ConfigProvider, FLICKR_ON));

      yield* search;
      yield* search;

      assert.strictEqual(sentTo(fetch, 'flickr.photos.licenses.getInfo').length, 1);
    });
  });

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
      listed.resolve(yield* Effect.promise(answer(answers[LICENCES_METHOD], 200)));
      const page = yield* Fiber.join(second);

      assert.deepStrictEqual([sentTo(fetch, LICENCES_METHOD).length, Array.isReadonlyArrayNonEmpty(page.candidates)], [1, true]);
    });
  });
});
