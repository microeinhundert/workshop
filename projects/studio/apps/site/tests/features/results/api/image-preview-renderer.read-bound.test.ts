import { assert, describe, it } from '@effect/vitest';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Effect, Fiber, Function, Option } from 'effect';
import { TestClock } from 'effect/testing';

import type { ImageStore } from '#src/features/drafts/model/image-store.ts';
import { ImagePreviewRenderer } from '#src/features/results/api/image-preview-renderer.ts';
import { originalBytes } from '#src/features/results/lib/reference-original.ts';
import type { PreviewSpec } from '#src/features/results/model/preview-spec.ts';
import { CodecPermit, MAX_PERMIT_IO } from '#src/shared/api/image-codec-permit.ts';
import { asset } from '#src/shared/api/r2-asset.ts';
import { ImageIdSchema } from '#src/shared/model/identifiers.ts';
import { PreviewKeySchema } from '#src/shared/model/preview-key.ts';

/**
 * The preview the reads below are rendered for.
 */
const SPEC: PreviewSpec = {
  key: PreviewKeySchema.make('test-detail'),
  quality: 80,
  view: 'detail',
  width: 320,
};

/**
 * A stored original of the given size whose body never yields a chunk and never settles its cancel, as a stalled
 * storage connection does.
 */
const stalledOriginal = (size: number) => {
  const body = new ReadableStream<Uint8Array>({
    cancel: () => {
      return Promise.withResolvers<void>().promise;
    },
  });

  return Effect.flatMap(
    asset(
      Option.some({
        arrayBuffer: () => {
          return Promise.resolve(new ArrayBuffer(0));
        },
        body,
        etag: 'etag',
        size,
        text: () => {
          return Promise.resolve('');
        },
      }),
    ),
    Effect.fromOption,
  );
};

describe('Image preview renderer read bound', () => {
  it.effect('frees the codec permit right after the read bound even when the stalled body never settles its cancel', () => {
    return Effect.gen(function* () {
      const permit = yield* CodecPermit.make;
      const renderer = new ImagePreviewRenderer(permit);
      const stalled = yield* stalledOriginal(png().length);

      const rendering = yield* renderer.render(stalled.readBytes, SPEC, Effect.succeed(true)).pipe(Effect.flip, Effect.forkScoped);
      yield* TestClock.adjust(MAX_PERMIT_IO);
      const failure = yield* Fiber.join(rendering);
      const free = yield* permit.withPermit(Function.constant('busy'))(Effect.succeed('free'));

      assert.deepStrictEqual([failure._tag, free], ['PreviewUnavailableError', 'free']);
    });
  });

  it.effect('frees the codec permit at the read bound when the fetch of a reference original stalls', () => {
    return Effect.gen(function* () {
      const permit = yield* CodecPermit.make;
      const renderer = new ImagePreviewRenderer(permit);

      const stalledStore: ImageStore = {
        get: () => {
          return Effect.never;
        },
        getPreview: () => {
          return Effect.succeedNone;
        },
        put: () => {
          return Effect.void;
        },
        putPreview: () => {
          return Effect.void;
        },
      };

      const rendering = yield* renderer.render(originalBytes(stalledStore, ImageIdSchema.make('stalled')), SPEC, Effect.succeed(true)).pipe(Effect.flip, Effect.forkScoped);
      yield* TestClock.adjust(MAX_PERMIT_IO);
      const failure = yield* Fiber.join(rendering);
      const free = yield* permit.withPermit(Function.constant('busy'))(Effect.succeed('free'));

      assert.deepStrictEqual([failure._tag, free], ['PreviewUnavailableError', 'free']);
    });
  });
});
