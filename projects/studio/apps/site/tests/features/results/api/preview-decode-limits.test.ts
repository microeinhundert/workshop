import { assert, describe, it } from '@effect/vitest';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Array, ByteSize, Effect, Option } from 'effect';

import { ImagePreviewRenderer } from '#src/features/results/api/image-preview-renderer.ts';
import { CODEC_MEMORY_BUDGET_BYTES, previewDecodeLimits, previewWorstCaseBytes, WORKER_MEMORY_BYTES } from '#src/features/results/api/preview-decode-limits.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { PreviewKeySchema } from '#src/shared/model/preview-key.ts';
import { dimensionsOf } from '#tests/helpers/image-inspection.ts';

/**
 * One mebibyte, in bytes.
 */
const MIB = ByteSize.toNumberUnsafe(ByteSize.mebibytes(1));

/**
 * The sizes in bytes of the originals whose limits are checked: from nothing to the largest result.
 */
const INPUT_SIZES = [0, 5 * MIB, 24 * MIB, 48 * MIB];

/**
 * Renders a detail preview of the given bytes at a width.
 */
const renderedDimensions = Effect.fnUntraced(function* (bytes: Uint8Array, width: number) {
  const permit = yield* CodecPermit.make;

  const preview = yield* new ImagePreviewRenderer(permit).render(
    Effect.succeed(bytes),
    {
      key: PreviewKeySchema.make('test-detail'),
      quality: 80,
      view: 'detail',
      width,
    },
    Effect.succeed(true),
  );

  return dimensionsOf(Option.getOrThrow(preview).data);
});

describe('Preview decode limits', () => {
  it.effect('render a 12 megapixel phone photo', () => {
    return Effect.gen(function* () {
      const dimensions = yield* renderedDimensions(
        png({
          height: 3024,
          width: 4032,
        }),
        640,
      );

      assert.deepStrictEqual(dimensions, [640, 480]);
    });
  });

  it.effect('scale an image taller than the largest preview down to fit it', () => {
    return Effect.gen(function* () {
      const dimensions = yield* renderedDimensions(
        png({
          height: 5120,
          width: 800,
        }),
        960,
      );

      assert.deepStrictEqual(dimensions, [400, 2560]);
    });
  });

  it('keep the worst case of a render within the codec memory budget for an original of any size', () => {
    const worstCases = Array.map(INPUT_SIZES, (inputBytes) => {
      return previewWorstCaseBytes(inputBytes, previewDecodeLimits(inputBytes));
    });

    assert.isTrue(
      Array.every(worstCases, (bytes) => {
        return bytes <= CODEC_MEMORY_BUDGET_BYTES;
      }),
    );
  });

  it('keep the codec memory budget within the isolate memory with headroom for the runtime', () => {
    assert.isAtMost(CODEC_MEMORY_BUDGET_BYTES, WORKER_MEMORY_BYTES - 32 * MIB);
  });

  it('leave room for a 2752 by 1536 pixel original of 6 MiB', () => {
    assert.isAtLeast(previewDecodeLimits(6 * MIB).maxPixels, 2752 * 1536);
  });

  it('leave room for a 4032 by 3024 pixel phone photo of 8 MiB', () => {
    assert.isAtLeast(previewDecodeLimits(8 * MIB).maxPixels, 4032 * 3024);
  });

  it('count an original over the largest result size as the largest size and refuse it as input', () => {
    const limits = previewDecodeLimits(100 * MIB);

    assert.deepStrictEqual([limits.maxPixels, limits.maxInputBytes], [previewDecodeLimits(48 * MIB).maxPixels, 48 * MIB]);
  });

  it.effect('refuse a preview of an original over the largest result size', () => {
    return Effect.gen(function* () {
      const permit = yield* CodecPermit.make;

      const failure = yield* new ImagePreviewRenderer(permit)
        .render(
          Effect.succeed(new Uint8Array(48 * MIB + 1)),
          {
            key: PreviewKeySchema.make('test-detail'),
            quality: 80,
            view: 'detail',
            width: 640,
          },
          Effect.succeed(true),
        )
        .pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'PreviewUnavailableError');
    });
  });

  it('bound the decoded frame by the pixels of the original', () => {
    const limits = previewDecodeLimits(5 * MIB);

    assert.strictEqual(limits.maxDecodedBytes, limits.maxPixels * 4);
  });

  it.effect('refuse a preview of an original with more pixels than its limit', () => {
    return Effect.gen(function* () {
      const permit = yield* CodecPermit.make;
      const renderer = new ImagePreviewRenderer(permit);

      const failure = yield* renderer
        .render(
          Effect.succeed(
            png({
              height: 4096,
              width: 4096,
            }),
          ),
          {
            key: PreviewKeySchema.make('test-detail'),
            quality: 80,
            view: 'detail',
            width: 640,
          },
          Effect.succeed(true),
        )
        .pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'PreviewUnavailableError');
    });
  });
});
