import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Record, String } from 'effect';

import { isStored, storedKeys } from '#tests/helpers/bucket.ts';
import { completedGeneration } from '#tests/helpers/completed-generation.ts';
import { imageKey, imagePreviewPrefix } from '#tests/helpers/storage-keys.ts';

/**
 * Completes a generation, then deletes it, and reads the scene upload of its draft before the draft is deleted.
 */
const draftWithoutGenerations = Effect.gen(function* () {
  const { fixture, ref } = yield* completedGeneration;

  const read = yield* fixture.tool('compose_read', {
    draftId: ref.draftId,
  });

  const scene = yield* Effect.fromOption(Record.get(read.images, 'scene'));
  yield* fixture.tool('compose_delete_generation', ref);

  return {
    fixture,
    ref,
    scene: scene.id,
  };
});

describe('Draft deletion', () => {
  it.effect('removes the draft and its uploads from storage', () => {
    return Effect.gen(function* () {
      const { fixture, ref, scene } = yield* draftWithoutGenerations;

      const deletion = yield* fixture.tool('compose_delete_draft', {
        draftId: ref.draftId,
      });

      const missing = yield* fixture.toolError('compose_draft_state', {
        draftId: ref.draftId,
      });

      assert.deepStrictEqual(deletion, {
        deleted: true,
        draftId: ref.draftId,
      });
      assert.isFalse(isStored(fixture.bucket, imageKey(scene)));
      assert.isFalse(
        Array.some(storedKeys(fixture.bucket), (key) => {
          return String.startsWith(key, imagePreviewPrefix(scene));
        }),
      );
      assert.strictEqual(missing.message, 'Composition not found');
    });
  });

  it.effect('keeps the draft and its uploads while a generation of it stands', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedGeneration;

      const read = yield* fixture.tool('compose_read', {
        draftId: ref.draftId,
      });

      const scene = yield* Effect.fromOption(Record.get(read.images, 'scene'));

      const refusal = yield* fixture.toolError('compose_delete_draft', {
        draftId: ref.draftId,
      });

      assert.match(refusal.message, /still has generations/u);
      assert.isTrue(isStored(fixture.bucket, imageKey(scene.id)));
    });
  });
});
