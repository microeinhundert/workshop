import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, ConfigProvider, Effect, pipe, String, Struct } from 'effect';

import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import { failureLabel } from '#tests/helpers/failure-label.ts';
import { FLICKR_FAILURES, FLICKR_ON, flickrAnswers, flickrFetch, flickrFixture, type FlickrMethodAnswers, flickrProviderOn, jsonText, sentRequests } from '#tests/helpers/flickr-search.ts';

/**
 * The snapshot id of the captured photograph.
 */
const PHOTO_ID = SnapshotIdSchema.make('flickr:53000000001');

/**
 * Asks Flickr for the captured photograph's detail through a `fetch` whose answers `edit` may replace, by method.
 */
const detailThrough = Effect.fnUntraced(function* (edit: FlickrMethodAnswers = {}) {
  const answers = yield* flickrAnswers();

  const fetch = flickrFetch(Struct.assign(answers, edit));

  const provider = yield* flickrProviderOn(fetch);
  const detail = yield* provider.detail(PHOTO_ID).pipe(Effect.provideService(ConfigProvider.ConfigProvider, FLICKR_ON), Effect.result);

  return {
    detail,
    fetch,
  };
});

/**
 * The detail of the captured photograph, with the answer of each method in `edit` replaced.
 */
const foundThrough = Effect.fnUntraced(function* (edit: FlickrMethodAnswers = {}) {
  const { detail } = yield* detailThrough(edit);

  return yield* Effect.fromResult(detail);
});

/**
 * The text of a captured answer with one text replaced.
 */
const edited = Effect.fnUntraced(function* (name: string, from: string, to: string) {
  const text = yield* flickrFixture(name);

  return pipe(text, String.replace(from, to));
});

layer(NodeServices.layer)('Flickr provider detail', (it) => {
  it.effect('answers with the photograph as a detail: its attribution, description, EXIF, large preview and download variant', () => {
    return Effect.gen(function* () {
      const found = yield* foundThrough();

      assert.deepStrictEqual(
        [found.id, found.attribution, found.description, found.exif, found.preview, found.download, found.restrictions, found.original],
        [
          PHOTO_ID,
          '"Marienplatz in the morning" by Erika Mustermann is licensed under CC BY 2.0. To view a copy of this license, visit https://creativecommons.org/licenses/by/2.0/.',
          'Taken on a sunny morning & busy.',
          {
            aperture: 5.6,
            exposureTime: '1/250',
            focalLength: 35,
            iso: 100,
            lens: 'RF35mm F1.8 MACRO IS STM',
          },
          {
            height: 1067,
            url: 'https://live.staticflickr.com/65535/53000000001_abc123_h.jpg',
            width: 1600,
          },
          {
            url: 'https://live.staticflickr.com/65535/53000000001_def456_o.jpg',
          },
          [],
          {
            height: 4000,
            mediaType: 'image/jpeg',
            width: 6000,
          },
        ],
      );
    });
  });

  it.effect('reads the camera from the file’s EXIF, and never lets a serial number or the artist reach the record', () => {
    return Effect.gen(function* () {
      const found = yield* foundThrough();
      const text = yield* jsonText(found);

      assert.deepStrictEqual(found.camera, {
        kind: 'camera',
        make: 'Canon',
        model: 'Canon EOS R6',
      });

      assert.deepStrictEqual([pipe(text, String.includes('012345678901')), pipe(text, String.includes('Artist'))], [false, false]);
    });
  });

  it.effect('takes a taken date the camera’s own EXIF day agrees with as the camera’s record', () => {
    return Effect.gen(function* () {
      const found = yield* foundThrough();

      assert.deepStrictEqual(
        found.captureDate,
        CaptureDateEvidence.cases.Known.make({
          date: '2025-06-14',
          precision: 'day',
          source: 'camera',
        }),
      );
    });
  });

  it.effect('holds the capture date as conflicting when the camera’s EXIF day differs from the taken date', () => {
    return Effect.gen(function* () {
      const exif = yield* edited('exif', '2025:06:14', '2024:01:02');

      const found = yield* foundThrough({
        'flickr.photos.getExif': exif,
      });

      assert.deepStrictEqual(
        found.captureDate,
        CaptureDateEvidence.cases.Conflicting.make({
          dates: ['2025-06-14', '2024-01-02'],
        }),
      );
    });
  });

  it.effect('holds a taken date of month granularity to the month, whatever the EXIF day says', () => {
    return Effect.gen(function* () {
      const info = yield* edited('info', '"takengranularity": 0', '"takengranularity": 4');

      const found = yield* foundThrough({
        'flickr.photos.getInfo': info,
      });

      assert.deepStrictEqual(
        found.captureDate,
        CaptureDateEvidence.cases.Known.make({
          date: '2025-06',
          precision: 'month',
          source: 'description',
        }),
      );
    });
  });

  it.effect('excludes a taken date flagged unknown', () => {
    return Effect.gen(function* () {
      const info = yield* edited('info', '"takenunknown": "0"', '"takenunknown": "1"');

      const found = yield* foundThrough({
        'flickr.photos.getInfo': info,
      });

      assert.deepStrictEqual(found.captureDate, CaptureDateEvidence.cases.Unknown.make({}));
    });
  });

  it.effect('excludes a taken date of circa granularity', () => {
    return Effect.gen(function* () {
      const info = yield* edited('info', '"takengranularity": 0', '"takengranularity": 8');

      const found = yield* foundThrough({
        'flickr.photos.getInfo': info,
      });

      assert.deepStrictEqual(found.captureDate, CaptureDateEvidence.cases.Unknown.make({}));
    });
  });

  it.effect('allows no download when the original’s address is listed but the owner does not allow downloads in getInfo', () => {
    return Effect.gen(function* () {
      const info = yield* edited('info', '"candownload": 1', '"candownload": 0');

      const found = yield* foundThrough({
        'flickr.photos.getInfo': info,
      });

      assert.isUndefined(found.download);
    });
  });

  it.effect('allows no download when the owner does not allow downloads in getSizes', () => {
    return Effect.gen(function* () {
      const sizes = yield* edited('sizes', '"candownload": 1', '"candownload": 0');

      const found = yield* foundThrough({
        'flickr.photos.getSizes': sizes,
      });

      assert.isUndefined(found.download);
    });
  });

  it.effect('allows no download when no original is listed, and describes the largest size as the original', () => {
    return Effect.gen(function* () {
      const sizes = yield* edited('sizes', '"label": "Original"', '"label": "Other"');

      const found = yield* foundThrough({
        'flickr.photos.getSizes': sizes,
      });

      assert.deepStrictEqual([found.download, found.original.width], [undefined, 6000]);
    });
  });

  it.effect('leaves the EXIF empty when the owner hides it', () => {
    return Effect.gen(function* () {
      const found = yield* foundThrough({
        'flickr.photos.getExif': FLICKR_FAILURES.permissionDenied,
      });

      assert.deepStrictEqual(
        [found.exif, found.camera],
        [
          {},
          {
            kind: 'unknown',
          },
        ],
      );
    });
  });

  it.effect('fails the detail when Flickr is unavailable for the EXIF, instead of showing a record without it', () => {
    return Effect.gen(function* () {
      const { detail } = yield* detailThrough({
        'flickr.photos.getExif': FLICKR_FAILURES.serviceUnavailable,
      });

      const failure = yield* Effect.fromResult(detail).pipe(Effect.flip);

      assert.strictEqual(failureLabel(failure), 'ProviderUnavailable');
    });
  });

  it.effect('asks for the info, sizes and EXIF of the photograph by its id, and the licences', () => {
    return Effect.gen(function* () {
      const { fetch } = yield* detailThrough();

      const asked = Array.map(sentRequests(fetch), (request) => {
        return [request.parameters.method, request.parameters.photo_id];
      });

      assert.sameDeepMembers(asked, [
        ['flickr.photos.getExif', '53000000001'],
        ['flickr.photos.getInfo', '53000000001'],
        ['flickr.photos.getSizes', '53000000001'],
        ['flickr.photos.licenses.getInfo', undefined],
      ]);
    });
  });

  it.effect('fails not found, naming the id, for a photograph Flickr does not hold', () => {
    return Effect.gen(function* () {
      const { detail } = yield* detailThrough({
        'flickr.photos.getInfo': FLICKR_FAILURES.photoNotFound,
        'flickr.photos.getSizes': FLICKR_FAILURES.photoNotFound,
      });

      const failure = yield* Effect.fromResult(detail).pipe(Effect.flip);

      assert.strictEqual(failureLabel(failure), 'SnapshotNotFoundError: Flickr holds no photograph flickr:53000000001');
    });
  });

  it.effect('fails not found for a photograph with no size on an allowed image host', () => {
    return Effect.gen(function* () {
      const sizes = yield* flickrFixture('sizes');

      const { detail } = yield* detailThrough({
        'flickr.photos.getSizes': pipe(sizes, String.replaceAll('live.staticflickr.com', 'tracker.example')),
      });

      const failure = yield* Effect.fromResult(detail).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'SnapshotNotFoundError');
    });
  });

  it.effect('reports a key Flickr refuses as a configuration failure', () => {
    return Effect.gen(function* () {
      const { detail } = yield* detailThrough({
        'flickr.photos.getInfo': FLICKR_FAILURES.invalidKey,
      });

      const failure = yield* Effect.fromResult(detail).pipe(Effect.flip);

      assert.strictEqual(failureLabel(failure), 'ProviderNotConfigured');
    });
  });
});
