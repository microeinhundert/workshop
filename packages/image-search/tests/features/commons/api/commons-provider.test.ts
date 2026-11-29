import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { type FetchStub, firstRequest, scriptedFetch } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { stubClient } from '@studio/test-kit/features/http/lib/http-client-stub.ts';
import { recordedCalls } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Array, ConfigProvider, Effect, Option, pipe, String } from 'effect';
import { HttpClient } from 'effect/http';

import { CommonsProvider } from '#src/features/commons/api/commons-provider.ts';
import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import { SnapshotSchema } from '#src/shared/model/snapshot.ts';
import { answer, commonsFixture } from '#tests/helpers/commons-fixtures.ts';

/**
 * The user agent the tests configure.
 */
const USER_AGENT = 'StudioTests/1.0 (test fixture)';

/**
 * The settings of a deployment that identifies itself to Wikimedia.
 */
const CONFIGURED = ConfigProvider.fromUnknown({
  WIKIMEDIA_USER_AGENT: USER_AGENT,
});

/**
 * Searches Commons for the first page of `Biergarten` through a scripted `fetch`, under the given settings.
 */
const searchThrough = Effect.fnUntraced(function* (fetch: FetchStub, settings: ConfigProvider.ConfigProvider) {
  const client = yield* stubClient(fetch.run);
  const provider = yield* CommonsProvider.make.pipe(Effect.provideService(HttpClient.HttpClient, client));

  return yield* provider
    .search({
      continuation: Option.none(),
      query: 'Biergarten',
    })
    .pipe(Effect.provideService(ConfigProvider.ConfigProvider, settings));
});

/**
 * A `fetch` that answers with the captured Biergarten search, rewritten by `edit`.
 */
const biergartenFetch = Effect.fnUntraced(function* (edit: (text: string) => string) {
  const text = yield* commonsFixture('biergarten-search');

  return scriptedFetch(answer(edit(text), 200));
});

layer(NodeServices.layer)('Commons provider', (it) => {
  it.effect('normalizes each file of the answer to a snapshot, in the order of the search', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.trim);

      const page = yield* searchThrough(fetch, CONFIGURED);

      assert.deepStrictEqual(
        Array.head(page.candidates),
        Option.some(
          SnapshotSchema.make({
            captureDate: CaptureDateEvidence.cases.Known.make({
              date: '2013-08-02',
              precision: 'day',
              source: 'description',
            }),
            creator: 'Martin Falbisoner',
            id: SnapshotIdSchema.make('commons:27562138'),
            licence: {
              name: 'CC BY-SA 3.0',
              url: 'https://creativecommons.org/licenses/by-sa/3.0',
            },
            original: {
              height: 2816,
              mediaType: 'image/jpeg',
              width: 4800,
            },
            provider: 'commons',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Biergarten_at_Night_2.JPG',
            thumbnail: {
              height: 375,
              url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Biergarten_at_Night_2.JPG/960px-Biergarten_at_Night_2.JPG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
              width: 640,
            },
            title: 'Biergarten at Night 2',
          }),
        ),
      );
    });
  });

  it.effect('continues where Commons says its results continue', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.trim);

      const page = yield* searchThrough(fetch, CONFIGURED);

      assert.deepStrictEqual(
        page.continuation,
        Option.some({
          continue: 'gsroffset||',
          gsroffset: '4',
        }),
      );
    });
  });

  it.effect('never reads the upload time as a capture date', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.replaceAll('"DateTimeOriginal"', '"DateTimeOriginalWithdrawn"'));

      const page = yield* searchThrough(fetch, CONFIGURED);

      assert.deepStrictEqual(
        Array.map(page.candidates, (snapshot) => {
          return snapshot.captureDate;
        }),
        [CaptureDateEvidence.cases.Unknown.make({}), CaptureDateEvidence.cases.Unknown.make({})],
      );
    });
  });

  it.effect('searches the file namespace with the configured user agent', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.trim);

      yield* searchThrough(fetch, CONFIGURED);

      const request = firstRequest(fetch);

      assert.deepStrictEqual([pipe(request.url, String.includes('gsrnamespace=6')), new Headers(request.init?.headers).get('user-agent')], [true, USER_AGENT]);
    });
  });

  it.effect('fails naming the setting, and sends nothing, while the user agent is not configured', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.trim);

      const failure = yield* searchThrough(fetch, ConfigProvider.fromUnknown({})).pipe(Effect.flip);

      assert.deepStrictEqual([failure.reason, pipe(failure.message, String.includes('WIKIMEDIA_USER_AGENT')), recordedCalls(fetch).length], ['configuration', true, 0]);
    });
  });

  it.effect('reports a refusal to go faster as rate-limited', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(answer('', 429));

      const failure = yield* searchThrough(fetch, CONFIGURED).pipe(Effect.flip);

      assert.strictEqual(failure.reason, 'rate-limited');
    });
  });

  it.effect('reports an answer it cannot read as an invalid response', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(answer('{"error":{"code":"badvalue"}}', 200));

      const failure = yield* searchThrough(fetch, CONFIGURED).pipe(Effect.flip);

      assert.strictEqual(failure.reason, 'invalid-response');
    });
  });

  it.effect('reports a server error as unavailable', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(answer('', 503));

      const failure = yield* searchThrough(fetch, CONFIGURED).pipe(Effect.flip);

      assert.strictEqual(failure.reason, 'unavailable');
    });
  });

  it.effect('reports a request that could not be sent as unavailable', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(() => {
        return Promise.reject(new TypeError('network down'));
      });

      const failure = yield* searchThrough(fetch, CONFIGURED).pipe(Effect.flip);

      assert.strictEqual(failure.reason, 'unavailable');
    });
  });

  it.effect('leaves out a file whose preview is on a host outside the allowlist', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.replace('"thumburl": "https://thumb.wikimedia.org', '"thumburl": "https://images.example.org'));

      const page = yield* searchThrough(fetch, CONFIGURED);

      assert.deepStrictEqual(
        Array.map(page.candidates, (snapshot) => {
          return snapshot.id;
        }),
        [SnapshotIdSchema.make('commons:125797042')],
      );
    });
  });

  it.effect('leaves out a file that is not an image', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.replaceAll('"image/jpeg"', '"application/pdf"'));

      const page = yield* searchThrough(fetch, CONFIGURED);

      assert.deepStrictEqual(page.candidates, []);
    });
  });

  it.effect('reads the date the camera wrote into the file', () => {
    return Effect.gen(function* () {
      const text = yield* commonsFixture('camera-dated-search');
      const fetch = scriptedFetch(answer(text, 200));

      const page = yield* searchThrough(fetch, CONFIGURED);

      assert.deepStrictEqual(
        Array.map(page.candidates, (snapshot) => {
          return snapshot.captureDate;
        }),
        [
          CaptureDateEvidence.cases.Known.make({
            date: '2024-06-02',
            precision: 'day',
            source: 'camera',
          }),
        ],
      );
    });
  });

  it.effect('answers an empty page, which ends the results, when Commons finds nothing', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(answer('{"batchcomplete":true}', 200));

      const page = yield* searchThrough(fetch, CONFIGURED);

      assert.deepStrictEqual(page, {
        candidates: [],
        continuation: Option.none(),
      });
    });
  });
});
