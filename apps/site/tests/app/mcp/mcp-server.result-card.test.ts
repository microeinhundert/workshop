import { assert, describe, it } from '@effect/vitest';
import { png } from '@studio/test-kit/features/images/lib/png-images.ts';
import { Array, Effect, MutableRef, Number, Option, Predicate } from 'effect';

import { MAX_CARD_PREVIEW_BYTES, MAX_CARD_PREVIEW_TOTAL_BYTES } from '#src/features/results/model/result-card-budget.ts';
import type { ResultCardSchema } from '#src/features/results/model/result-card.ts';
import { generationPath, ORIGIN, type WireRef } from '#tests/helpers/addresses.ts';
import { completedGeneration } from '#tests/helpers/completed-generation.ts';
import { readyGroup, setup } from '#tests/helpers/group-scenarios.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { resultCardOf } from '#tests/helpers/result-card-meta.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

/**
 * A square of RGB noise: its previews are large for their size, and it is cheap enough to render for every member of a
 * large group.
 */
const NOISY_SQUARE = png({
  height: 700,
  noise: true,
  width: 700,
});

/**
 * How many members the large group holds.
 */
const LARGE_GROUP = 15;

/**
 * How many members one group call submits or polls.
 */
const GROUP_STEP = 3;

/**
 * The result card of a tool call's result.
 */
const cardOfCall = Effect.fnUntraced(function* (fixture: Studio, name: 'compose_group_status' | 'compose_poll' | 'compose_poll_group' | 'compose_result', ref: WireRef) {
  const result = yield* fixture.call(name, ref);

  return yield* resultCardOf(result);
});

/**
 * The bytes the base64 text of a preview stands for.
 */
const bytesOf = (base64: string) => {
  return Math.floor((base64.length * 3) / 4);
};

/**
 * The bytes of each preview the card carries.
 */
const previewBytesOf = (card: typeof ResultCardSchema.Type) => {
  return Array.flatMap(card.images, ({ preview }) => {
    const sizes = Option.map(Option.fromUndefinedOr(preview), ({ data }) => {
      return bytesOf(data);
    });

    return Option.toArray(sizes);
  });
};

/**
 * A group of noisy photos, of which every member is ready: each preview of it is large, so the group's previews
 * together outgrow the budget of one tool result.
 */
const largeReadyGroup = Effect.gen(function* () {
  const fixture = yield* studio({
    result: NOISY_SQUARE,
  });

  const { ref } = yield* fixture.prepared;

  const args = {
    count: LARGE_GROUP,
    draftId: ref.draftId,
    requestId: 'large-group',
  };

  yield* Effect.forEach(
    Array.range(1, LARGE_GROUP / GROUP_STEP),
    () => {
      return fixture.tool('compose_generate_group', args);
    },
    {
      concurrency: 1,
    },
  );

  MutableRef.set(fixture.state.ready, true);

  const groupRef = {
    draftId: ref.draftId,
    requestId: args.requestId,
  };

  yield* Effect.forEach(
    Array.range(0, LARGE_GROUP / GROUP_STEP - 1),
    (step) => {
      return fixture.tool('compose_poll_group', {
        ...groupRef,
        pollCursor: step * GROUP_STEP,
      });
    },
    {
      concurrency: 1,
    },
  );

  return {
    fixture,
    groupRef,
  };
});

describe(
  'Result card of the result and poll tools',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.effect('shows a completed image with its preview, summary facts and absolute links', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const card = yield* cardOfCall(fixture, 'compose_result', ref);
        const image = yield* Effect.fromNullishOr(card.images[0]);

        assert.deepStrictEqual([card.images.length, image.status, image.mime, image.downloadUrl, image.detailsUrl, image.preview?.mime], [1, 'Ready', 'image/png', ORIGIN + generationPath('download', ref), ORIGIN + generationPath('results', ref), 'image/png']);
        assert.isDefined(image.size);
        assert.isDefined(image.created);
      });
    });

    it.effect('shows a pending poll as an image without preview or links', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const { ref } = yield* fixture.submitted;

        const card = yield* cardOfCall(fixture, 'compose_poll', ref);
        const image = yield* Effect.fromNullishOr(card.images[0]);

        assert.deepStrictEqual([image.status === 'Ready', image.preview, image.downloadUrl, image.detailsUrl], [false, undefined, undefined, undefined]);
      });
    });

    it.effect('shows a ready poll with its preview', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const card = yield* cardOfCall(fixture, 'compose_poll', ref);
        const image = yield* Effect.fromNullishOr(card.images[0]);

        assert.isDefined(image.preview);
      });
    });

    it.effect('keeps the structured content of the result free of the card', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const response = yield* fixture.call('compose_result', ref);

        assert.isFalse(Predicate.hasProperty(response.structuredContent, 'preview'));
        assert.isFalse(Predicate.hasProperty(response.structuredContent, 'images'));
      });
    });

    it.effect('caps each preview and the total of one result for a large group, keeping every image and link', () => {
      return Effect.gen(function* () {
        const { fixture, groupRef } = yield* largeReadyGroup;

        const card = yield* cardOfCall(fixture, 'compose_group_status', groupRef);
        const sizes = previewBytesOf(card);

        assert.lengthOf(card.images, LARGE_GROUP);
        assert.isAtMost(Array.reduce(sizes, 0, Number.max), MAX_CARD_PREVIEW_BYTES);
        assert.isAtMost(Number.sumAll(sizes), MAX_CARD_PREVIEW_TOTAL_BYTES);
        assert.isBelow(sizes.length, LARGE_GROUP);
        assert.isTrue(
          Array.every(card.images, ({ detailsUrl }) => {
            return Predicate.isNotUndefined(detailsUrl);
          }),
        );
      });
    });

    it.effect('shows the members of a group that is still generating as images without preview or links', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* setup(2);

        const card = yield* cardOfCall(fixture, 'compose_poll_group', ref);

        assert.lengthOf(card.images, 2);
        assert.deepStrictEqual(
          Array.map(card.images, ({ detailsUrl, preview, status }) => {
            return [status === 'Ready', preview, detailsUrl];
          }),
          [
            [false, undefined, undefined],
            [false, undefined, undefined],
          ],
        );
      });
    });

    it.effect('shows the members of a ready group each with a preview', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* readyGroup(2);

        const card = yield* cardOfCall(fixture, 'compose_group_status', ref);

        assert.lengthOf(previewBytesOf(card), 2);
      });
    });
  },
);
