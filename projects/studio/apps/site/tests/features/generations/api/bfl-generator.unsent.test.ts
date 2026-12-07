import { assert, describe, it } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Duration, Effect, Fiber } from 'effect';
import { TestClock } from 'effect/testing';

import { ImageIdSchema } from '#src/shared/model/identifiers.ts';
import { assetOfBytes } from '#src/shared/model/stored-asset.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { generatorWith, TEST_KEY } from '#tests/helpers/bfl-adapter.ts';
import { acceptedSubmission } from '#tests/helpers/bfl-api.ts';
import { CAPTION } from '#tests/helpers/draft-inputs.ts';

/**
 * A stored reference image whose bytes cannot be read.
 */
const unreadableReference = {
  asset: {
    ...assetOfBytes(new Uint8Array([1]), 'image/png'),
    readBytes: Effect.fail(
      NotFoundError.make({
        message: 'Read failed',
      }),
    ),
  },
  id: ImageIdSchema.make('scene'),
  mime: 'image/png',
  size: 1,
};

/**
 * A stored reference image whose bytes never arrive.
 */
const stalledReference = {
  ...unreadableReference,
  asset: {
    ...unreadableReference.asset,
    readBytes: Effect.never,
  },
};

describe('BFL submissions that cannot be sent', () => {
  it.effect('fails a submission whose reference cannot be read as not sent, without calling BFL', () => {
    const fetch = respondWith(acceptedSubmission);

    return Effect.gen(function* () {
      const generator = yield* generatorWith(fetch);

      const failure = yield* Effect.flip(
        generator.submit(
          {
            boundingBoxes: [],
            images: {
              scene: unreadableReference,
            },
            prompt: CAPTION,
            resolution: '2k',
          },
          TEST_KEY,
        ),
      );

      assert.strictEqual(failure.reason._tag, 'BflNotSent');
      assert.lengthOf(recordedCalls(fetch), 0);
    });
  });

  it.effect('fails a submission whose request is not built in time as not sent, without calling BFL', () => {
    const fetch = respondWith(acceptedSubmission);

    return Effect.gen(function* () {
      const generator = yield* generatorWith(fetch);

      const fiber = yield* generator
        .submit(
          {
            boundingBoxes: [],
            images: {
              scene: stalledReference,
            },
            prompt: CAPTION,
            resolution: '2k',
          },
          TEST_KEY,
        )
        .pipe(Effect.flip, Effect.forkScoped);

      yield* TestClock.adjust(Duration.seconds(10));
      const failure = yield* Fiber.join(fiber);

      assert.strictEqual(failure.reason._tag, 'BflNotSent');
      assert.lengthOf(recordedCalls(fetch), 0);
    });
  });
});
