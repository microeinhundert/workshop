import { assert, describe, it } from '@effect/vitest';
import { Array, Cause, Deferred, Duration, Effect, ErrorReporter, Fiber, Layer, MutableRef, Predicate } from 'effect';

import { MAX_CARD_PREVIEW_TOTAL_BYTES } from '#src/features/results/model/result-card-budget.ts';
import { MAX_PERMIT_IO } from '#src/shared/api/image-codec-permit.ts';
import { abortableToolCall, clientConnection } from '#tests/helpers/client-disconnect.ts';
import { encodeResult } from '#tests/helpers/encoded-result.ts';
import { forgetPreviews } from '#tests/helpers/forgotten-previews.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { LARGE_GROUP, largeReadyGroup } from '#tests/helpers/large-ready-group.ts';
import { probedPreviews } from '#tests/helpers/probed-previews.ts';
import { resultCardOf } from '#tests/helpers/result-card-meta.ts';

/**
 * How long the abort of a card read may take to end it: a second less than {@link MAX_PERMIT_IO}, past which the
 * read's own I/O timeout would end it, so a read that ends sooner ended by the abort.
 */
const ABORT_ENDS_READ = Duration.millis(Duration.toMillis(MAX_PERMIT_IO) - 1000);

/**
 * The tile previews a group's card reads, which a group whose standard previews are prepared does not render again
 * unless they are forgotten.
 */
const GROUP_TILE = 'tile-320';

/**
 * Most JSON characters beside the previews that the whole result of a group may take: the card's facts and links, the
 * summary and the structured content of fifteen images.
 */
const RESULT_OVERHEAD = 40_000;

/**
 * The base64 characters that stand for the bytes.
 */
const base64Length = (bytes: number) => {
  return Math.ceil(bytes / 3) * 4;
};

/**
 * A large ready group whose group tiles are forgotten, on a renderer the test steers and with an error reporter that
 * records the defects it is handed.
 */
const groupWithForgottenTiles = Effect.gen(function* () {
  const { layer, probe } = yield* probedPreviews;
  const reported = MutableRef.make<readonly Cause.Cause<unknown>[]>([]);

  const reporter = ErrorReporter.layer([
    ErrorReporter.make(({ cause }) => {
      MutableRef.update(reported, Array.append(cause));
    }),
  ]);

  const { fixture, groupRef } = yield* largeReadyGroup({
    replacements: Layer.merge(layer, reporter),
  });

  yield* forgetPreviews(fixture, GROUP_TILE);

  return {
    fixture,
    groupRef,
    probe,
    reported,
  };
});

describe(
  'Rendering for the result card',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.live('answers a group status with its summary and structured content when reading the card crashes', () => {
      return Effect.gen(function* () {
        const { fixture, groupRef, probe, reported } = yield* groupWithForgottenTiles;
        MutableRef.set(probe.mode, 'crash');

        const response = yield* fixture.call('compose_group_status', groupRef);
        const card = yield* resultCardOf(response);

        assert.isNotTrue(response.isError);
        assert.isDefined(response.structuredContent);
        assert.lengthOf(card.images, LARGE_GROUP);
        assert.isTrue(
          Array.every(card.images, ({ mime, preview }) => {
            return Predicate.isUndefined(mime) && Predicate.isUndefined(preview);
          }),
        );
        assert.isTrue(Array.some(MutableRef.get(reported), Cause.hasDies));
      });
    });

    it.live('ends the render of an aborted card read and frees the codec permit', () => {
      return Effect.gen(function* () {
        const { fixture, groupRef, probe } = yield* groupWithForgottenTiles;
        MutableRef.set(probe.mode, 'stall');

        const client = clientConnection();

        const reading = yield* abortableToolCall(fixture, {
          args: groupRef,
          name: 'compose_group_status',
          signal: client.signal,
        }).pipe(Effect.exit, Effect.forkChild);

        yield* Deferred.await(probe.entered);
        client.disconnect();

        yield* Fiber.join(reading).pipe(Effect.timeout(ABORT_ENDS_READ));

        MutableRef.set(probe.mode, 'real');
        const answered = yield* fixture.call('compose_group_status', groupRef);
        const card = yield* resultCardOf(answered);

        assert.isTrue(MutableRef.get(probe.interrupted));
        assert.isDefined(card.images[0]?.preview);
      });
    });

    it.live('renders no preview once the budget of a large group is spent', () => {
      return Effect.gen(function* () {
        const { fixture, groupRef, probe } = yield* groupWithForgottenTiles;
        MutableRef.set(probe.mode, 'count');

        const answered = yield* fixture.call('compose_group_status', groupRef);
        const card = yield* resultCardOf(answered);

        const carried = Array.length(
          Array.filter(card.images, ({ preview }) => {
            return Predicate.isNotUndefined(preview);
          }),
        );

        assert.isBelow(carried, LARGE_GROUP);
        assert.isAtMost(MutableRef.get(probe.renders), carried + 2);
      });
    });

    it.live('bounds the whole result of a large group, its _meta included', () => {
      return Effect.gen(function* () {
        const { fixture, groupRef } = yield* largeReadyGroup();

        const response = yield* fixture.call('compose_group_status', groupRef);
        const encoded = yield* encodeResult(response);

        assert.isBelow(encoded.length, base64Length(MAX_CARD_PREVIEW_TOTAL_BYTES) + RESULT_OVERHEAD);
      });
    });
  },
);
