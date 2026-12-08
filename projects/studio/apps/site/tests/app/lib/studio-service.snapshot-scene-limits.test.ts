import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import type { SnapshotDetail } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import { LicenceNotPermitted } from '@microeinhundert/studio-image-search/shared/model/snapshot-failures.ts';
import { recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, ByteSize, Effect, Number, Option, Ref, Stream } from 'effect';

import { StudioService } from '#src/app/lib/studio-service.ts';
import { DownloadTooLarge, SnapshotDownloadRefusedError } from '#src/shared/model/snapshot-download-failures.ts';
import { applicationLayer } from '#tests/helpers/application-fixture.ts';
import { CC_BY, CC_BY_NC, providerDelivers, providerHolds, sceneOf } from '#tests/helpers/snapshot-scenes.ts';

/**
 * Bytes in a mebibyte.
 */
const MEBIBYTE = ByteSize.toNumberUnsafe(ByteSize.mebibytes(1));

/**
 * A photograph whose original is stated to be 12 MiB, over the 9 MiB attachment limit, with a preview that fits.
 */
const HEAVY_ORIGINAL: SnapshotDetail = {
  ...CC_BY,
  download: {
    bytes: 12 * MEBIBYTE,
    url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Photo_1.jpg',
  },
};

/**
 * A photograph whose original is 5000 × 4000 pixels, over the 16-megapixel limit, with a preview that fits.
 */
const WIDE_ORIGINAL: SnapshotDetail = {
  ...CC_BY,
  original: {
    height: 4000,
    mediaType: 'image/jpeg',
    width: 5000,
  },
};

/**
 * A photograph none of whose files fits: a heavy original and a preview over the pixel limit.
 */
const NOTHING_FITS: SnapshotDetail = {
  ...HEAVY_ORIGINAL,
  preview: {
    height: 4000,
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Photo_1.jpg/5000px-Photo_1.jpg',
    width: 5000,
  },
};

/**
 * A body of the given number of 1 MiB chunks that counts the chunks pulled from it and notes when its transfer is
 * released, however it ends.
 */
const countedBody = Effect.fnUntraced(function* (chunks: number) {
  const pulled = yield* Ref.make(0);
  const released = yield* Ref.make(false);

  const body = Stream.fromIterable(Array.replicate(new Uint8Array(MEBIBYTE), chunks)).pipe(
    Stream.tap(() => {
      return Ref.update(pulled, Number.increment);
    }),
    Stream.ensuring(Ref.set(released, true)),
  );

  return {
    body,
    pulled,
    released,
  };
});

layer(applicationLayer, {
  buildPerTest: true,
})('Attaching a snapshot whose original is over the attachment limits', (it) => {
  it.effect('attaches the preview of an original that is over the size limit, and says so in the provenance', () => {
    return Effect.gen(function* () {
      const ports = yield* providerHolds(HEAVY_ORIGINAL);
      const studio = yield* StudioService;
      const draft = yield* studio.create();

      const updated = yield* studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1'));

      assert.strictEqual(updated.scene?.provenance?.variant, 'preview');
      assert.deepStrictEqual(
        Array.map(recordedCalls(ports.snapshotFile), ([target]) => {
          return target.variant;
        }),
        ['preview'],
      );
    });
  });

  it.effect('attaches the preview of an original that is over the pixel limit', () => {
    return Effect.gen(function* () {
      yield* providerHolds(WIDE_ORIGINAL);
      const studio = yield* StudioService;
      const draft = yield* studio.create();

      const updated = yield* studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1'));

      assert.strictEqual(updated.scene?.provenance?.variant, 'preview');
    });
  });

  it.effect('refuses a snapshot none of whose files fits, naming it and the limits, before any fetch', () => {
    return Effect.gen(function* () {
      const ports = yield* providerHolds(NOTHING_FITS);
      const studio = yield* StudioService;
      const draft = yield* studio.create();

      const failure = yield* Effect.flip(studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1')));

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      deepStrictEqual(failure.reason, DownloadTooLarge.make());
      assert.include(failure.message, 'commons:1');
      assert.include(failure.message, '12 MiB, over the 9 MiB limit');
      assert.include(failure.message, '5000 × 4000 pixels, over the 16-megapixel limit');
      assert.lengthOf(recordedCalls(ports.snapshotFile), 0);
    });
  });

  it.effect('checks the rights before it falls back to the preview', () => {
    return Effect.gen(function* () {
      const ports = yield* providerHolds({
        ...HEAVY_ORIGINAL,
        licence: CC_BY_NC.licence,
      });

      const studio = yield* StudioService;
      const draft = yield* studio.create();

      const failure = yield* Effect.flip(studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1')));

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      deepStrictEqual(failure.reason, LicenceNotPermitted.make());
      assert.lengthOf(recordedCalls(ports.snapshotFile), 0);
    });
  });

  it.effect('cuts off a body that streams past the attachment limit without declaring a length', () => {
    return Effect.gen(function* () {
      const { body, pulled, released } = yield* countedBody(100);

      yield* providerDelivers(CC_BY, body, Option.none());
      const studio = yield* StudioService;
      const draft = yield* studio.create();

      const failure = yield* Effect.flip(studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1')));

      const saved = yield* studio.read({
        draftId: draft.id,
      });

      const pulledChunks = yield* Ref.get(pulled);
      const isReleased = yield* Ref.get(released);

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      deepStrictEqual(failure.reason, DownloadTooLarge.make());
      assert.isBelow(pulledChunks, 20);
      assert.isTrue(isReleased);
      assert.isUndefined(saved.scene);
    });
  });

  it.effect('refuses a file whose declared size is over the limit without pulling a byte', () => {
    return Effect.gen(function* () {
      const { body, pulled } = yield* countedBody(30);

      yield* providerDelivers(CC_BY, body, Option.some(20 * MEBIBYTE));
      const studio = yield* StudioService;
      const draft = yield* studio.create();

      const failure = yield* Effect.flip(studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1')));
      const pulledChunks = yield* Ref.get(pulled);

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      deepStrictEqual(failure.reason, DownloadTooLarge.make());
      assert.strictEqual(pulledChunks, 0);
    });
  });

  it.effect('reports a licence refusal over a size refusal when every file is too large', () => {
    return Effect.gen(function* () {
      const ports = yield* providerHolds({
        ...NOTHING_FITS,
        licence: CC_BY_NC.licence,
      });

      const studio = yield* StudioService;
      const draft = yield* studio.create();

      const failure = yield* Effect.flip(studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1')));

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      deepStrictEqual(failure.reason, LicenceNotPermitted.make());
      assert.lengthOf(recordedCalls(ports.snapshotFile), 0);
    });
  });
});
