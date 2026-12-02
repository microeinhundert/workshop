import { assert, describe, it } from '@effect/vitest';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Array, Duration, Effect, Fiber, Function, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { ImagePreviewRenderer } from '#src/features/results/api/image-preview-renderer.ts';
import { CodecPermit, MAX_PERMIT_IO } from '#src/shared/api/image-codec-permit.ts';

/**
 * A ranged source over in-memory bytes that records each read it serves.
 */
const recordingSource = (data: Uint8Array, reads: Ref.Ref<readonly string[]>) => {
  return {
    read: (offset: number, length: number) => {
      return Ref.update(reads, Array.append('read')).pipe(Effect.as(data.subarray(offset, offset + length)));
    },
    size: data.length,
  };
};

/**
 * A fresh codec permit and a renderer on it.
 */
const rendererWithPermit = Effect.map(CodecPermit.make, (permit) => {
  return {
    permit,
    renderer: new ImagePreviewRenderer(permit),
  };
});

describe('Image preview renderer inspection', () => {
  it.effect('reads the original only once it holds the codec permit', () => {
    return Effect.gen(function* () {
      const { permit, renderer } = yield* rendererWithPermit;
      const holder = yield* Effect.never.pipe(permit.withPermit(Function.constant('busy')), Effect.forkScoped);
      yield* Effect.yieldNow;

      const reads = yield* Ref.make<readonly string[]>([]);

      const inspecting = yield* renderer
        .inspect(
          recordingSource(
            png({
              height: 3,
              width: 4,
            }),
            reads,
          ),
        )
        .pipe(Effect.forkScoped);

      yield* TestClock.adjust(Duration.millis(500));
      const whileWaiting = yield* Ref.get(reads);
      yield* Fiber.interrupt(holder);
      yield* TestClock.adjust(Duration.millis(50));
      const size = yield* Fiber.join(inspecting);

      assert.deepStrictEqual(
        [whileWaiting, size],
        [
          [],
          {
            height: 3,
            width: 4,
          },
        ],
      );
    });
  });

  it.effect('fails as unavailable with the permit wait as its cause when the codec permit stays taken for ten seconds', () => {
    return Effect.gen(function* () {
      const { permit, renderer } = yield* rendererWithPermit;
      yield* Effect.never.pipe(permit.withPermit(Function.constant('busy')), Effect.forkScoped);
      yield* Effect.yieldNow;

      const reads = yield* Ref.make<readonly string[]>([]);
      const inspecting = yield* renderer.inspect(recordingSource(png(), reads)).pipe(Effect.flip, Effect.forkScoped);
      yield* TestClock.adjust(Duration.millis(10_050));
      const failure = yield* Fiber.join(inspecting);

      assert.deepStrictEqual([failure._tag, failure.cause], ['PreviewUnavailableError', 'The wait for the codec permit ran out']);
    });
  });

  it.effect('frees the codec permit at the read bound when the read of the original stalls', () => {
    return Effect.gen(function* () {
      const { permit, renderer } = yield* rendererWithPermit;

      const stalled = {
        read: () => {
          return Effect.never;
        },
        size: 1,
      };

      const inspecting = yield* renderer.inspect(stalled).pipe(Effect.flip, Effect.forkScoped);
      yield* TestClock.adjust(MAX_PERMIT_IO);
      const failure = yield* Fiber.join(inspecting);
      const free = yield* permit.withPermit(Function.constant('busy'))(Effect.succeed('free'));

      assert.deepStrictEqual([failure.cause, free], ['The read of the original outlasted its bound under the codec permit', 'free']);
    });
  });

  it.effect('reads only the header blocks of a large original, never the whole of it', () => {
    return Effect.gen(function* () {
      const { renderer } = yield* rendererWithPermit;
      const reads = yield* Ref.make<readonly string[]>([]);

      const original = png({
        height: 2048,
        width: 2048,
      });

      yield* renderer.inspect(recordingSource(original, reads));
      const count = yield* Ref.get(reads);

      assert.deepStrictEqual(count, ['read']);
    });
  });

  it.effect('interrupts the read in flight when the read bound ends the inspection', () => {
    return Effect.gen(function* () {
      const { renderer } = yield* rendererWithPermit;
      const interrupted = yield* Ref.make(false);

      const stalled = {
        read: () => {
          return Effect.never.pipe(
            Effect.onInterrupt(() => {
              return Ref.set(interrupted, true);
            }),
          );
        },
        size: 1,
      };

      const inspecting = yield* renderer.inspect(stalled).pipe(Effect.flip, Effect.forkScoped);
      yield* TestClock.adjust(MAX_PERMIT_IO);
      yield* Fiber.join(inspecting);
      yield* Effect.yieldNow;
      const stopped = yield* Ref.get(interrupted);

      assert.isTrue(stopped);
    });
  });
});
