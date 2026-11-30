import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { firstRequest, scriptedFetch } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { Array, Effect, Option, pipe, String } from 'effect';
import { Url } from 'effect/http';

import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import { SnapshotSchema } from '#src/shared/model/snapshot.ts';
import { answer, commonsFixture } from '#tests/helpers/commons-fixtures.ts';
import { biergartenFetch, CONFIGURED, searchThrough, USER_AGENT } from '#tests/helpers/commons-search.ts';

layer(NodeServices.layer)('Commons provider', (it) => {
  it.effect('normalizes each file of the answer to a snapshot, in the order of the search', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.trim);

      const page = yield* searchThrough(fetch, CONFIGURED);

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
            captureDate: CaptureDateEvidence.cases.Known.make({
              date: '2013-08-02',
              precision: 'day',
              source: 'description',
            }),
            creator: 'Martin Falbisoner',
            id: SnapshotIdSchema.make('commons:27562138'),
            licence: {
              kind: 'cc-by-sa',
              name: 'CC BY-SA 3.0',
              url: 'https://creativecommons.org/licenses/by-sa/3.0',
            },
            location: {
              evidence: 'unknown',
            },
            original: {
              height: 2816,
              mediaType: 'image/jpeg',
              width: 4800,
            },
            provider: 'commons',
            setting: {
              reasons: [],
              status: 'unknown',
            },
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

  it.effect.each<{
    readonly host: string;
  }>([
    {
      host: 'https://images.example.org',
    },
    {
      host: 'https://thumb.wikimedia.org:8443',
    },
    {
      host: 'https://visitor@thumb.wikimedia.org',
    },
    {
      host: 'https://:secret@thumb.wikimedia.org',
    },
  ])('leaves out a file whose preview is not on an allowed image origin, such as $host', ({ host }) => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.replace('"thumburl": "https://thumb.wikimedia.org', `"thumburl": "${host}`));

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

      const wholeFetch = yield* biergartenFetch(String.trim);
      const whole = yield* searchThrough(wholeFetch, CONFIGURED);

      assert.deepStrictEqual([page.candidates, page.unreadable], [[], whole.candidates.length]);
    });
  });

  it.effect('counts a file without an allowed preview as unreadable', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.replaceAll('"thumburl"', '"thumburlWithdrawn"'));

      const page = yield* searchThrough(fetch, CONFIGURED);
      const wholeFetch = yield* biergartenFetch(String.trim);
      const whole = yield* searchThrough(wholeFetch, CONFIGURED);

      assert.deepStrictEqual([page.candidates, page.unreadable], [[], whole.candidates.length]);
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

  it.effect('leaves out a file without extent and keeps the rest', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.replace('"width": 4800', '"width": 0'));

      const page = yield* searchThrough(fetch, CONFIGURED);

      assert.deepStrictEqual(
        Array.map(page.candidates, (snapshot) => {
          return snapshot.id;
        }),
        [SnapshotIdSchema.make('commons:125797042')],
      );
      assert.strictEqual(page.unreadable, 1);
    });
  });

  it.effect('lets the fixed search parameters win over a continuation that carries them', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.trim);

      yield* searchThrough(
        fetch,
        CONFIGURED,
        Option.some({
          continue: 'gsroffset||',
          generator: 'allpages',
          gsrlimit: '500',
          gsroffset: '50',
        }),
      );

      const url = yield* Effect.fromResult(Url.fromString(firstRequest(fetch).url));

      assert.deepStrictEqual([url.searchParams.get('generator'), url.searchParams.get('gsrlimit'), url.searchParams.get('gsroffset'), url.searchParams.get('continue')], ['search', '50', '50', 'gsroffset||']);
    });
  });

  it.effect('answers an empty page, which ends the results, when Commons finds nothing', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(answer('{"batchcomplete":true}', 200));

      const page = yield* searchThrough(fetch, CONFIGURED);

      assert.deepStrictEqual(page, {
        candidates: [],
        continuation: Option.none(),
        unreadable: 0,
      });
    });
  });
});
