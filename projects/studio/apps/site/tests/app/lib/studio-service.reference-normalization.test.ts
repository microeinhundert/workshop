import { assert, layer } from '@effect/vitest';
import { iccProfile } from '@microeinhundert/test-kit/features/images/lib/icc-profiles.ts';
import { exifOrientation, withJpegSegments } from '@microeinhundert/test-kit/features/images/lib/jpeg-segments.ts';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, ByteSize, Effect, Record, Schema, Tuple } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import { ReferenceKeySchema } from '#src/features/drafts/model/reference-images.ts';
import { AttachmentError } from '#src/shared/model/attachment-failures.ts';
import type { DraftId } from '#src/shared/model/identifiers.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { prepared } from '#tests/helpers/application-scenarios.ts';
import { CAPTION, layout } from '#tests/helpers/draft-inputs.ts';
import { dimensionsOf, jpegOf, metadataOf, storedFormOf } from '#tests/helpers/image-inspection.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { NOISY_PHOTO } from '#tests/helpers/noisy-photo.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';

/**
 * Whether a failure is an attachment failure.
 */
const isAttachmentError = Schema.is(AttachmentError);

/**
 * Whether a failure is a validation failure.
 */
const isValidationError = Schema.is(ValidationError);

/**
 * A PNG whose embedded profile describes gray samples, which no JPEG of RGB pixels can carry.
 */
const grayTaggedPng = () => {
  const profile = iccProfile();

  return png({
    icc: new Uint8Array([...profile.subarray(0, 16), ...new TextEncoder().encode('GRAY'), ...profile.subarray(20)]),
  });
};

/**
 * A stored upright JPEG (no EXIF segment) one byte over half the 20 MiB budget of the bytes a submission sends: Studio
 * sends such an image as it is stored, without decoding it, so a scene and a person of this size exceed the budget
 * without encoding that many bytes of image first.
 */
const OVER_HALF_THE_BUDGET: ImageBytes = {
  data: new Uint8Array(ByteSize.toNumberUnsafe(ByteSize.mebibytes(10)) + 1),
  mime: 'image/jpeg',
};

/**
 * Replaces the stored bytes of a draft's images in the given roles, as uploads stored before normalization would be.
 * The draft is read once, before any image changes.
 */
const storeImages = Effect.fn('storeImages')(function* (app: Studio, draftId: DraftId, images: { readonly [key: string]: ImageBytes }) {
  const applicationFixture = yield* ApplicationFixture;

  const read = yield* app.read({
    draftId,
  });

  yield* Effect.forEach(
    Record.toEntries(images),
    ([role, image]) => {
      return Effect.gen(function* () {
        const reference = yield* Effect.fromOption(Record.get(read.images, role));

        yield* applicationFixture.ports.images.put(reference.id, image);
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Attaches optional references under the given keys and saves the prompt and layout again, so the draft can generate.
 */
const attachReferences = Effect.fn('attachReferences')(function* (app: Studio, draftId: DraftId, keys: readonly string[]) {
  yield* Effect.forEach(
    keys,
    (key) => {
      return app.attachImage({
        draftId,
        file: {},
        purpose: 'Use the clothing cut and fabric',
        referenceKey: ReferenceKeySchema.make(key),
        role: 'reference',
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* app.update({
    boxes: layout(),
    draftId,
    prompt: CAPTION,
  });
});

/**
 * The noisy photo as a stored PNG for each of the given roles.
 */
const noisyPhotos = (roles: readonly string[]) => {
  return Record.fromEntries(
    Array.map(roles, (role) => {
      return Tuple.make(role, {
        data: NOISY_PHOTO,
        mime: 'image/png',
      });
    }),
  );
};

/**
 * The bytes the last paid submission sent for the image in the given role.
 */
const sentImage = Effect.fn('sentImage')(function* (role: string) {
  const applicationFixture = yield* ApplicationFixture;
  const [input] = yield* Effect.fromOption(Array.last(recordedCalls(applicationFixture.generator.submit)));
  const image = yield* Effect.fromOption(Record.get(input.images, role));

  return yield* image.asset.readBytes;
});

layer(applicationLayer, {
  buildPerTest: true,
})('Reference normalization at submission', (it) => {
  it.effect('submits a stored PNG reference as a JPEG', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* prepared;

      yield* app.generate(ref);

      const sent = yield* sentImage('scene');
      const metadata = yield* metadataOf(sent);

      assert.strictEqual(metadata.mimeType, 'image/jpeg');
    });
  });

  it.effect('submits a stored JPEG with an EXIF rotation upright', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      const jpeg = yield* jpegOf(png(), 90);
      yield* storeImages(app, draft.id, {
        scene: {
          data: withJpegSegments(jpeg, [exifOrientation(6)]),
          mime: 'image/jpeg',
        },
      });

      yield* app.generate(ref);

      const sent = yield* sentImage('scene');
      assert.deepStrictEqual(dimensionsOf(sent), [384, 512]);
    });
  });

  it.effect('passes a normalized JPEG reference through unchanged', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      const upright = yield* storedFormOf(png());
      yield* storeImages(app, draft.id, {
        scene: {
          data: upright,
          mime: 'image/jpeg',
        },
      });

      yield* app.generate(ref);

      const sent = yield* sentImage('scene');
      assert.deepStrictEqual(sent, upright);
    });
  });

  it.effect(
    'budgets the bytes it sends, not the larger stored originals',
    () => {
      return Effect.gen(function* () {
        const { app, draft, ref } = yield* prepared;
        yield* attachReferences(app, draft.id, ['outfit']);
        yield* storeImages(app, draft.id, noisyPhotos(['scene', 'person', 'ref_image_2']));

        yield* app.generate(ref);

        yield* expectSubmissions(1);
      });
    },
    IMAGE_WORK_TIMEOUT,
  );

  it.effect('rejects a draft whose normalized references exceed the budget before submitting', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      yield* storeImages(app, draft.id, {
        person: OVER_HALF_THE_BUDGET,
        scene: OVER_HALF_THE_BUDGET,
      });

      const failure = yield* Effect.flip(app.generate(ref));

      assert.isTrue(isValidationError(failure));
      assert.match(failure.message, /20 MiB/u);
      yield* expectSubmissions(0);
    });
  });

  it.effect('fails with an attachment error and submits nothing when a reference cannot be encoded', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      yield* storeImages(app, draft.id, {
        scene: {
          data: grayTaggedPng(),
          mime: 'image/png',
        },
      });

      const failure = yield* Effect.flip(app.generate(ref));

      assert.isTrue(isAttachmentError(failure));
      yield* expectSubmissions(0);
    });
  });
});
