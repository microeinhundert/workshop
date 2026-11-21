import { assert, describe, it } from '@effect/vitest';
import { answerNext, forgetCalls } from '@studio/test-kit/scripted-operation.ts';
import { Array, Effect, MutableRef, Record, String, Struct } from 'effect';

import { GenerationRecordSchema } from '#src/features/generations/model/generation-record.ts';
import { StorageConflictError } from '#src/shared/model/studio-failures.ts';
import { generationPath, type WireRef } from '#tests/helpers/addresses.ts';
import { isStored, storedEncoded, storedJson } from '#tests/helpers/bucket.ts';
import { completedGeneration } from '#tests/helpers/completed-generation.ts';
import { beforeFirstPut, writtenJson } from '#tests/helpers/put-hooks.ts';
import { jobKey, jobRecord, resultKey } from '#tests/helpers/storage-keys.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Completes a generation and deletes it.
 */
const deletedCompletion = Effect.gen(function* () {
  const { fixture, ref } = yield* completedGeneration;
  yield* fixture.tool('compose_delete_generation', ref);

  return {
    fixture,
    ref,
  };
});

/**
 * Fails the first deletion with a storage conflict and lets later deletions through.
 */
const failFirstDeletion = (fixture: Studio) => {
  answerNext(fixture.bucket.deletes, () => {
    return Promise.reject(
      StorageConflictError.make({
        message: 'Temporary storage failure',
      }),
    );
  });
};

/**
 * Deletes the generation just before the poll writes its Ready job record.
 */
const deleteBeforeReadySave = (fixture: Studio, ref: WireRef) => {
  beforeFirstPut(
    fixture.bucket,
    (write) => {
      if (write.key !== jobKey(ref)) {
        return Effect.succeed(false);
      }

      return Effect.map(writtenJson(write, GenerationRecordSchema), (record) => {
        return record.status === 'Ready';
      });
    },
    fixture.tool('compose_delete_generation', ref),
  );
};

describe('Individual generation deletion', () => {
  it.effect('removes stored image bytes', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* deletedCompletion;

      assert.isFalse(isStored(fixture.bucket, resultKey(ref)));
    });
  });

  it.effect('purges saved prompts from the retained deletion marker', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* deletedCompletion;

      const marker = yield* storedEncoded(fixture.bucket, jobRecord(ref));

      assert.deepStrictEqual(Array.sort(Struct.keys(marker), String.Order), ['created', 'deletedAt', 'draftId', 'requestId', 'resolution', 'status']);
    });
  });

  it.effect('removes the generation from gallery listings', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* deletedCompletion;

      const page = yield* fixture.tool('compose_generations');

      assert.deepStrictEqual(page.generations, []);
    });
  });

  it.effect('removes the generation from draft history', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* deletedCompletion;

      const history = yield* fixture.tool('compose_history', {
        draftId: ref.draftId,
      });

      assert.deepStrictEqual(history.generations, []);
    });
  });

  it.effect('prevents a reused deleted request ID from submitting another paid job', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* deletedCompletion;
      forgetCalls(fixture.fetch);

      yield* fixture.tool('compose_generate', ref);

      assert.lengthOf(fixture.requests(''), 0);
    });
  });

  it.effect('preserves draft reference images', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedGeneration;

      const before = yield* fixture.tool('compose_read', {
        draftId: ref.draftId,
      });

      yield* fixture.tool('compose_delete_generation', ref);

      const after = yield* fixture.tool('compose_read', {
        draftId: ref.draftId,
      });

      assert.deepStrictEqual(after.images, before.images);
    });
  });

  it.effect('preserves an existing follow-up draft', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedGeneration;

      const child = yield* fixture.tool('compose_edit', {
        ...ref,
        instruction: 'Extend the hair',
      });

      yield* fixture.tool('compose_delete_generation', ref);

      const read = yield* fixture.tool('compose_read', {
        draftId: child.id,
      });

      const scene = yield* Effect.fromOption(Record.get(read.images, 'scene'));
      assert.match(scene.id, /./u);
    });
  });

  it.effect('does not delete another user’s generation', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedGeneration;

      yield* fixture.call('compose_delete_generation', ref, 'bob');

      assert.isTrue(isStored(fixture.bucket, resultKey(ref)));
    });
  });

  it.effect('is safe to retry the same deletion', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* deletedCompletion;

      const retried = yield* fixture.tool('compose_delete_generation', ref);

      assert.isTrue(retried.deleted);
    });
  });

  it.effect('can resume a deletion after a failed image purge', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedGeneration;
      failFirstDeletion(fixture);
      yield* fixture.call('compose_delete_generation', ref);

      yield* fixture.tool('compose_delete_generation', ref);

      assert.isFalse(isStored(fixture.bucket, resultKey(ref)));
    });
  });

  it.effect.each([
    {
      route: 'results',
    },
    {
      route: 'image',
    },
    {
      route: 'download',
    },
  ])('blocks the deleted generation’s /$route URL', ({ route }) => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* deletedCompletion;

      const response = yield* fixture.get(generationPath(route, ref));

      assert.strictEqual(response.status, 404);
    });
  });

  it.effect('prevents a concurrent conditional save from overwriting deletion', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.submitted;
      deleteBeforeReadySave(fixture, ref);
      MutableRef.set(fixture.state.ready, true);

      yield* fixture.call('compose_poll', ref);

      const record = yield* storedJson(fixture.bucket, jobRecord(ref));
      assert.strictEqual(record.status, 'Deleted');
    });
  });

  it.effect('does not contact BFL during deletion', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedGeneration;
      forgetCalls(fixture.fetch);

      yield* fixture.tool('compose_delete_generation', ref);

      assert.lengthOf(fixture.requests(''), 0);
    });
  });
});
