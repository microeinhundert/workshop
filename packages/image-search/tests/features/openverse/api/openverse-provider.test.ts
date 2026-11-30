import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { createRequests, firstRequest } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { recordedCalls } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Array, ConfigProvider, Duration, Effect, Option, pipe, Result, String } from 'effect';
import { Url } from 'effect/http';
import { TestClock } from 'effect/testing';

import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import { SnapshotSchema } from '#src/shared/model/snapshot.ts';
import { ANONYMOUS, candidateIds, germanyFetch, germanyPage, openverseProviderOn, openverseSearchThrough, PARTIAL, REGISTERED, registeredFetch } from '#tests/helpers/openverse-search.ts';

/**
 * Rewrites the two vector drawings of the captured search into photographs, which the finder reads.
 */
const asPhotographs = String.replaceAll('"filetype": "svg"', '"filetype": "jpg"');

/**
 * The query parameters of the first request a fetch stub captured.
 */
const searchParametersOf = (fetch: Parameters<typeof firstRequest>[0]) => {
  return Result.getOrThrow(Url.fromString(firstRequest(fetch).url)).searchParams;
};

layer(NodeServices.layer)('Openverse provider', (it) => {
  it.effect('normalizes an image of another source to a snapshot with no camera, no authenticity evidence and no capture date', () => {
    return Effect.gen(function* () {
      const page = yield* germanyPage(String.trim);

      assert.deepStrictEqual(
        Array.head(page.candidates),
        Option.some(
          SnapshotSchema.make({
            authenticity: {
              reasons: [],
              status: 'unknown',
            },
            camera: {
              kind: 'unknown',
            },
            captureDate: CaptureDateEvidence.cases.Unknown.make({}),
            creator: 'barnyz',
            id: SnapshotIdSchema.make('openverse:9070e62d-f73b-41f9-b7aa-28f35a5ee13c'),
            licence: {
              kind: 'cc-by-nc-nd',
              name: 'CC BY-NC-ND 2.0',
              url: 'https://creativecommons.org/licenses/by-nc-nd/2.0/',
            },
            original: {
              height: 232,
              mediaType: 'image/jpeg',
              width: 1024,
            },
            provider: 'openverse',
            sourceUrl: 'https://www.flickr.com/photos/75487768@N04/8077601066',
            thumbnail: {
              height: 136,
              url: 'https://api.openverse.org/v1/images/9070e62d-f73b-41f9-b7aa-28f35a5ee13c/thumb/',
              width: 600,
            },
            title: 'Germany',
          }),
        ),
      );
    });
  });

  it.effect('never reads the time Openverse indexed an image as its capture date', () => {
    return Effect.gen(function* () {
      const page = yield* germanyPage(asPhotographs);

      assert.deepStrictEqual(
        Array.map(page.candidates, (snapshot) => {
          return snapshot.captureDate;
        }),
        Array.replicate(CaptureDateEvidence.cases.Unknown.make({}), 3),
      );
    });
  });

  it.effect('keeps the Commons origin of an image Openverse took from Wikimedia, besides its own', () => {
    return Effect.gen(function* () {
      const page = yield* germanyPage(asPhotographs);
      const wikimedia = yield* Effect.fromOption(Array.get(page.candidates, 1));

      assert.deepStrictEqual(
        [wikimedia.id, wikimedia.alsoFrom],
        [
          'openverse:5b99f0fd-52d8-4746-a53b-072d94fcd832',
          [
            {
              id: 'commons:6207281',
              provider: 'commons',
              sourceUrl: 'https://commons.wikimedia.org/w/index.php?curid=6207281',
            },
          ],
        ],
      );
    });
  });

  it.effect('names no Commons origin for an image of Wikimedia whose page is not a Commons page id', () => {
    return Effect.gen(function* () {
      const page = yield* germanyPage((text) => {
        return pipe(text, String.replaceAll('curid=', 'title='), asPhotographs);
      });

      assert.deepStrictEqual(
        Array.map(page.candidates, (snapshot) => {
          return snapshot.alsoFrom;
        }),
        [undefined, undefined, undefined],
      );
    });
  });

  it.effect('names no Commons origin for an image of another source whose page is on Commons', () => {
    return Effect.gen(function* () {
      const page = yield* germanyPage((text) => {
        return pipe(text, String.replaceAll('"source": "wikimedia"', '"source": "flickr"'), asPhotographs);
      });

      assert.deepStrictEqual(
        Array.map(page.candidates, (snapshot) => {
          return snapshot.alsoFrom;
        }),
        [undefined, undefined, undefined],
      );
    });
  });

  it.effect('counts a vector drawing as unreadable, and keeps the photograph', () => {
    return Effect.gen(function* () {
      const page = yield* germanyPage(String.trim);

      assert.deepStrictEqual([candidateIds(page), page.unreadable], [['openverse:9070e62d-f73b-41f9-b7aa-28f35a5ee13c'], 2]);
    });
  });

  it.effect('counts an image with no size as unreadable', () => {
    return Effect.gen(function* () {
      const page = yield* germanyPage(String.replaceAll('"width": 1024', '"width": null'));

      assert.deepStrictEqual([page.candidates, page.unreadable], [[], 3]);
    });
  });

  it.effect.each<{
    readonly thumbnail: string;
  }>([
    {
      thumbnail: 'https://images.example.org/thumb/',
    },
    {
      thumbnail: 'https://api.openverse.org:8443/thumb/',
    },
    {
      thumbnail: 'https://visitor@api.openverse.org/thumb/',
    },
    {
      thumbnail: 'http://api.openverse.org/thumb/',
    },
  ])('counts an image whose preview is not on an allowed image origin as unreadable, such as $thumbnail', ({ thumbnail }) => {
    return Effect.gen(function* () {
      const page = yield* germanyPage((text) => {
        return pipe(text, String.replace(/"thumbnail": "[^"]*"/u, `"thumbnail": "${thumbnail}"`));
      });

      assert.deepStrictEqual([page.candidates, page.unreadable], [[], 3]);
    });
  });

  it.effect('counts an image that is no Openverse image as unreadable instead of failing the page', () => {
    return Effect.gen(function* () {
      const page = yield* germanyPage(String.replace('"license": "by-nc-nd"', '"license": 7'));

      assert.strictEqual(page.unreadable, 3);
    });
  });

  it.effect('continues at the next page of the search, until its last page', () => {
    return Effect.gen(function* () {
      const first = yield* germanyPage(String.trim);
      const last = yield* germanyPage(String.replace('"page": 1,', '"page": 12,'));

      assert.deepStrictEqual(
        [first.continuation, last.continuation],
        [
          Option.some({
            page: '2',
          }),
          Option.none(),
        ],
      );
    });
  });

  it.effect('searches photographs under the licences the finder can pass, page by page, anonymously', () => {
    return Effect.gen(function* () {
      const fetch = yield* germanyFetch(String.trim);

      yield* openverseSearchThrough(
        fetch,
        ANONYMOUS,
        Option.some({
          page: '3',
        }),
      );

      const request = firstRequest(fetch);
      const parameters = searchParametersOf(fetch);

      assert.deepStrictEqual(
        [
          pipe(request.url, String.startsWith('https://api.openverse.org/v1/images/?')),
          parameters.get('q'),
          parameters.get('page'),
          parameters.get('page_size'),
          parameters.get('category'),
          parameters.get('license'),
          new Headers(request.init?.headers).has('authorization'),
        ],
        [true, 'Germany', '3', '20', 'photograph', 'cc0,pdm,by,by-sa,by-nc,by-nc-sa', false],
      );
    });
  });

  it.effect('asks for the first page when the search has no continuation', () => {
    return Effect.gen(function* () {
      const fetch = yield* germanyFetch(String.trim);

      yield* openverseSearchThrough(fetch, ANONYMOUS);

      assert.strictEqual(searchParametersOf(fetch).get('page'), '1');
    });
  });

  it.effect('searches as the registered client with the token of its credentials when both settings are set', () => {
    return Effect.gen(function* () {
      const fetch = yield* registeredFetch();

      yield* openverseSearchThrough(fetch, REGISTERED);

      const [tokenRequest, searchRequest] = recordedCalls(fetch);

      assert.deepStrictEqual([new Request(tokenRequest?.[0] ?? '', tokenRequest?.[1]).method, new Headers(searchRequest?.[1]?.headers).get('authorization')], ['POST', 'Bearer test-access-token']);
    });
  });

  it.effect('asks for the token once and reuses it for the next search', () => {
    return Effect.gen(function* () {
      const fetch = yield* registeredFetch();

      const provider = yield* openverseProviderOn(fetch);

      const search = {
        continuation: Option.none(),
        query: 'Germany',
      };

      yield* provider.search(search).pipe(Effect.provideService(ConfigProvider.ConfigProvider, REGISTERED));
      yield* provider.search(search).pipe(Effect.provideService(ConfigProvider.ConfigProvider, REGISTERED));

      assert.strictEqual(createRequests(fetch)('auth_tokens').length, 1);
    });
  });

  it.effect('searches anonymously when only one of the two credentials is set', () => {
    return Effect.gen(function* () {
      const fetch = yield* germanyFetch(String.trim);

      yield* openverseSearchThrough(fetch, PARTIAL);

      assert.strictEqual(createRequests(fetch)('auth_tokens').length, 0);
    });
  });

  it.effect('asks for a new token once the last has nearly expired', () => {
    return Effect.gen(function* () {
      const fetch = yield* registeredFetch();

      const provider = yield* openverseProviderOn(fetch);

      const search = {
        continuation: Option.none(),
        query: 'Germany',
      };

      yield* provider.search(search).pipe(Effect.provideService(ConfigProvider.ConfigProvider, REGISTERED));
      yield* TestClock.adjust(Duration.seconds(36_000 - 60));
      yield* provider.search(search).pipe(Effect.provideService(ConfigProvider.ConfigProvider, REGISTERED));

      assert.strictEqual(createRequests(fetch)('auth_tokens').length, 2);
    });
  });
});
