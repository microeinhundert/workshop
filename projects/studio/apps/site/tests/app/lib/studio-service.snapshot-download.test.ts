import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import type { SnapshotDetail } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import { LicenceUnknown, OriginalUnavailable, ProviderRestricted } from '@microeinhundert/studio-image-search/shared/model/snapshot-failures.ts';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { answerAlways, recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Option, Stream, Struct } from 'effect';

import { StudioService } from '#src/app/lib/studio-service.ts';
import { SnapshotDownloadRefusedError } from '#src/shared/model/snapshot-download-failures.ts';
import type { SnapshotDownloadRequest } from '#src/shared/model/snapshot-download-request.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { commonsSnapshotDetail } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The photograph the tests download: a Commons detail that passes the rights, with its original on the upload host.
 */
const DOWNLOADABLE: SnapshotDetail = {
  ...commonsSnapshotDetail(1),
  licence: {
    kind: 'cc-by-sa',
    name: 'CC BY-SA 4.0',
    url: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  restrictions: [],
};

/**
 * A request for the original of the photograph.
 */
const ORIGINAL: SnapshotDownloadRequest = {
  id: SnapshotIdSchema.make('commons:1'),
  licenceMode: 'commercial',
  variant: 'original',
};

/**
 * Scripts the provider to hold the given detail and to deliver the given bytes as a JPEG.
 */
const providerHolds = Effect.fnUntraced(function* (detail: SnapshotDetail, bytes: Uint8Array = Uint8Array.of(1, 2, 3)) {
  const { ports } = yield* ApplicationFixture;

  answerAlways(ports.snapshotDetail, () => {
    return Effect.succeed(detail);
  });
  answerAlways(ports.snapshotFile, () => {
    return Effect.succeed({
      body: Stream.make(bytes),
      mediaType: 'image/jpeg',
      size: Option.some(bytes.byteLength),
    });
  });

  return ports;
});

layer(applicationLayer, {
  buildPerTest: true,
})('Snapshot downloads', (it) => {
  it.effect('serves the provider’s original with a name that carries its media type’s extension', () => {
    return Effect.gen(function* () {
      const ports = yield* providerHolds(DOWNLOADABLE, Uint8Array.of(9, 8, 7));
      const studio = yield* StudioService;

      const download = yield* studio.snapshotFile(ORIGINAL);
      const bytes = yield* Stream.mkUint8Array(download.body);

      assert.deepStrictEqual(
        {
          bytes: [...bytes],
          fileName: download.fileName,
          mediaType: download.mediaType,
          targets: recordedCalls(ports.snapshotFile),
        },
        {
          bytes: [9, 8, 7],
          fileName: 'photo-1.jpg',
          mediaType: 'image/jpeg',
          targets: [
            [
              {
                url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Photo_1.jpg',
                variant: 'original',
              },
            ],
          ],
        },
      );
    });
  });

  it.effect('serves the preview only when the request asks for it, named as the preview', () => {
    return Effect.gen(function* () {
      const ports = yield* providerHolds(DOWNLOADABLE);
      const studio = yield* StudioService;

      const download = yield* studio.snapshotFile({
        ...ORIGINAL,
        variant: 'preview',
      });

      assert.strictEqual(download.fileName, 'photo-1-preview.jpg');
      assert.deepStrictEqual(recordedCalls(ports.snapshotFile)[0]?.[0].variant, 'preview');
    });
  });

  it.effect('fails closed on unknown reuse rights without fetching anything', () => {
    return Effect.gen(function* () {
      const ports = yield* providerHolds({
        ...DOWNLOADABLE,
        licence: {
          kind: 'unknown',
        },
      });

      const studio = yield* StudioService;
      const failure = yield* Effect.flip(studio.snapshotFile(ORIGINAL));

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      deepStrictEqual(failure.reason, LicenceUnknown.make());
      assert.lengthOf(recordedCalls(ports.snapshotFile), 0);
    });
  });

  it.effect('does not circumvent the restrictions a provider states', () => {
    return Effect.gen(function* () {
      const ports = yield* providerHolds({
        ...DOWNLOADABLE,
        restrictions: ['personality'],
      });

      const studio = yield* StudioService;
      const failure = yield* Effect.flip(studio.snapshotFile(ORIGINAL));

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      deepStrictEqual(
        failure.reason,
        ProviderRestricted.make({
          restrictions: ['personality'],
        }),
      );
      assert.lengthOf(recordedCalls(ports.snapshotFile), 0);
    });
  });

  it.effect('never turns a missing original into a smaller file', () => {
    return Effect.gen(function* () {
      const ports = yield* providerHolds(Struct.omit(DOWNLOADABLE, ['download']));
      const studio = yield* StudioService;
      const failure = yield* Effect.flip(studio.snapshotFile(ORIGINAL));

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      deepStrictEqual(
        failure.reason,
        OriginalUnavailable.make({
          why: 'not-offered',
        }),
      );
      assert.lengthOf(recordedCalls(ports.snapshotFile), 0);
    });
  });

  it.effect('exports the attribution manifest of the original, dated by the clock', () => {
    return Effect.gen(function* () {
      yield* providerHolds(DOWNLOADABLE);
      const studio = yield* StudioService;

      const attribution = yield* studio.snapshotAttribution(ORIGINAL);

      assert.strictEqual(attribution.fileName, 'photo-1-attribution.json');
      assert.deepStrictEqual([attribution.manifest.checkedOn, attribution.manifest.modified, attribution.manifest.licence.name], ['1970-01-01', false, 'CC BY-SA 4.0']);
    });
  });

  it.effect('refuses the manifest as it refuses the file when the rights are unknown', () => {
    return Effect.gen(function* () {
      yield* providerHolds({
        ...DOWNLOADABLE,
        licence: {
          kind: 'unknown',
        },
      });

      const studio = yield* StudioService;
      const failure = yield* Effect.flip(studio.snapshotAttribution(ORIGINAL));

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
    });
  });
});
