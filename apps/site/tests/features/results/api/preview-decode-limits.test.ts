import { assert, describe, it } from '@effect/vitest';
import { png } from '@studio/test-kit/features/images/lib/png-images.ts';
import { Effect } from 'effect';

import { ImagePreviewRenderer } from '#src/features/results/api/image-preview-renderer.ts';
import { CODEC_MEMORY_BUDGET_BYTES, PREVIEW_DECODE_LIMITS, previewWorstCaseBytes, WORKER_MEMORY_BYTES } from '#src/features/results/api/preview-decode-limits.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { PreviewKeySchema } from '#src/shared/model/preview-key.ts';

describe('Preview decode limits', () => {
  it('keep the worst case of a render within the codec memory budget', () => {
    assert.isAtMost(previewWorstCaseBytes(PREVIEW_DECODE_LIMITS), CODEC_MEMORY_BUDGET_BYTES);
  });

  it('keep the codec memory budget within the isolate memory with headroom for the runtime', () => {
    assert.isAtMost(CODEC_MEMORY_BUDGET_BYTES, WORKER_MEMORY_BYTES - 32 * 1024 * 1024);
  });

  it('bound the decoded frame by the pixels of the original', () => {
    assert.strictEqual(PREVIEW_DECODE_LIMITS.maxDecodedBytes, PREVIEW_DECODE_LIMITS.maxPixels * 4);
  });

  it.effect('refuse a preview of an original with more pixels than the limit', () => {
    return Effect.gen(function* () {
      const permit = yield* CodecPermit.make;
      const renderer = new ImagePreviewRenderer(permit);

      const failure = yield* renderer
        .render(
          Effect.succeed(
            png({
              height: 2049,
              width: 2048,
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
