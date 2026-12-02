import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { firstRequest } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { ByteSize, Effect, Function, pipe, String, Struct } from 'effect';

import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { SnapshotDetailSchema } from '#src/shared/model/snapshot-detail.ts';
import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import { capturedDetail, CONFIGURED, detailFetch, detailThrough, USER_AGENT } from '#tests/helpers/commons-search.ts';
import { failureLabel } from '#tests/helpers/failure-label.ts';

layer(NodeServices.layer)('Commons provider detail', (it) => {
  it.effect('normalizes the file to a detail with its EXIF, its upload date and its download variant', () => {
    return Effect.gen(function* () {
      const detail = yield* capturedDetail(String.trim);

      assert.deepStrictEqual(
        detail,
        SnapshotDetailSchema.make({
          attribution: 'Ada Example / Wikimedia Commons',
          authenticity: {
            reasons: ['EXIF camera: Canon EOS R6'],
            status: 'no-guarantee',
          },
          camera: {
            kind: 'camera',
            make: 'Canon',
            model: 'Canon EOS R6',
          },
          captureDate: CaptureDateEvidence.cases.Known.make({
            date: '2024-06-02',
            precision: 'day',
            source: 'description',
          }),
          creator: 'Ada Example',
          description: 'A busy street & its cafe',
          download: {
            bytes: ByteSize.toNumberUnsafe(ByteSize.mebibytes(5)),
            url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Street.jpg',
          },
          exif: {
            aperture: 2.8,
            exposureTime: '1/250',
            focalLength: 35,
            iso: 200,
            lens: 'RF24-70mm F2.8 L IS USM',
          },
          id: SnapshotIdSchema.make('commons:1'),
          licence: {
            kind: 'cc-by-sa',
            name: 'CC BY-SA 4.0',
            url: 'https://creativecommons.org/licenses/by-sa/4.0',
          },
          location: {
            country: 'DE',
            evidence: 'gps',
            point: {
              lat: 52.5163,
              lon: 13.3777,
            },
          },
          original: {
            height: 3000,
            mediaType: 'image/jpeg',
            width: 4000,
          },
          preview: {
            height: 1200,
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Street.jpg/1600px-Street.jpg',
            width: 1600,
          },
          provider: 'commons',
          restrictions: ['personality', 'trademarked'],
          setting: {
            reasons: [],
            status: 'unknown',
          },
          sourceUrl: 'https://commons.wikimedia.org/wiki/File:Street.jpg',
          title: 'Street in Munich',
          uploadDate: '2024-06-03',
        }),
      );
    });
  });

  it.effect('never carries a serial number or the owner’s name of the camera', () => {
    return Effect.gen(function* () {
      const detail = yield* capturedDetail(String.trim);

      assert.deepStrictEqual(Struct.keys(detail.exif), ['aperture', 'exposureTime', 'focalLength', 'iso', 'lens']);
    });
  });

  it.effect('reduces provider markup in the title, the creator and the description to plain text', () => {
    return Effect.gen(function* () {
      const detail = yield* capturedDetail(String.trim);

      assert.deepStrictEqual([detail.title, detail.creator, detail.description], ['Street in Munich', 'Ada Example', 'A busy street & its cafe']);
    });
  });

  it.effect('keeps the upload date apart from an unknown capture date', () => {
    return Effect.gen(function* () {
      const detail = yield* capturedDetail(String.replace('"DateTimeOriginal"', '"DateTimeOriginalWithdrawn"'));

      assert.deepStrictEqual([detail.captureDate, detail.uploadDate], [CaptureDateEvidence.cases.Unknown.make({}), '2024-06-03']);
    });
  });

  it.effect('reads an aperture written as a decimal', () => {
    return Effect.gen(function* () {
      const detail = yield* capturedDetail(String.replace('"28/10"', '"5.6"'));

      assert.strictEqual(detail.exif.aperture, 5.6);
    });
  });

  it.effect('reads a focal length written as a number', () => {
    return Effect.gen(function* () {
      const detail = yield* capturedDetail(String.replace('"35/1"', '35'));

      assert.strictEqual(detail.exif.focalLength, 35);
    });
  });

  it.effect('leaves out an exposure value that is not a number', () => {
    return Effect.gen(function* () {
      const detail = yield* capturedDetail(String.replace('"28/10"', '"wide open"'));

      assert.strictEqual(detail.exif.aperture, undefined);
    });
  });

  it.effect('asks for one file by its page id with its metadata, a large preview and the configured user agent', () => {
    return Effect.gen(function* () {
      const fetch = yield* detailFetch(String.trim);

      yield* detailThrough(fetch, CONFIGURED, SnapshotIdSchema.make('commons:1'));

      const request = firstRequest(fetch);

      assert.deepStrictEqual(
        [pipe(request.url, String.includes('pageids=1')), pipe(request.url, String.includes('iiurlwidth=1600')), pipe(request.url, String.includes('timestamp')), new Headers(request.init?.headers).get('user-agent')],
        [true, true, true, USER_AGENT],
      );
    });
  });

  it.effect('fails not found, naming the id, for a page that does not exist', () => {
    return Effect.gen(function* () {
      const fetch = yield* detailFetch(Function.constant('{"batchcomplete":true,"query":{"pages":[{"pageid":1,"missing":true}]}}'));

      const failure = yield* detailThrough(fetch, CONFIGURED).pipe(Effect.flip);

      assert.strictEqual(failureLabel(failure), 'SnapshotNotFoundError: Wikimedia Commons holds no photograph commons:1');
    });
  });

  it.effect('fails as not found for an answer without pages', () => {
    return Effect.gen(function* () {
      const failure = yield* capturedDetail(Function.constant('{"batchcomplete":true}')).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'SnapshotNotFoundError');
    });
  });

  it.effect('reads the lens from a file that names it as Lens', () => {
    return Effect.gen(function* () {
      const detail = yield* capturedDetail(String.replace('"LensModel"', '"Lens"'));

      assert.strictEqual(detail.exif.lens, 'RF24-70mm F2.8 L IS USM');
    });
  });

  it.effect('fails as not found for a file that is not an image', () => {
    return Effect.gen(function* () {
      const failure = yield* capturedDetail(String.replaceAll('"image/jpeg"', '"application/pdf"')).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'SnapshotNotFoundError');
    });
  });

  it.effect('fails as not found for a file whose preview is not on an allowed image origin', () => {
    return Effect.gen(function* () {
      const failure = yield* capturedDetail(String.replace('"thumburl": "https://upload.wikimedia.org', '"thumburl": "https://images.example.org')).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'SnapshotNotFoundError');
    });
  });

  it.effect('offers no download for an original outside the Commons image hosts', () => {
    return Effect.gen(function* () {
      const detail = yield* capturedDetail(String.replace('"url": "https://upload.wikimedia.org', '"url": "https://images.example.org'));

      assert.deepStrictEqual(detail.download, undefined);
    });
  });

  it.effect('reports an answer that reports an error as an invalid response', () => {
    return Effect.gen(function* () {
      const fetch = yield* detailFetch(Function.constant('{"error":{"code":"badvalue"}}'));

      const reason = yield* detailThrough(fetch, CONFIGURED).pipe(
        Effect.catchTag('SnapshotProviderError', (failure) => {
          return Effect.succeed(failure.reason._tag);
        }),
      );

      assert.strictEqual(reason, 'ProviderResponseInvalid');
    });
  });
});
