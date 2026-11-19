import { describe, it } from '@effect/vitest';
import { Array, Effect, MutableRef, Record, String, Struct } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { generationPath, type WireRef } from '#tests/helpers/addresses.ts';
import { isStored, storedEncoded, storedJson } from '#tests/helpers/bucket.ts';
import { beforeFirstPut, writtenJson } from '#tests/helpers/put-hooks.ts';
import { jobKey, jobRecord, resultKey } from '#tests/helpers/storage-keys.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import { GenerationRecordSchema } from '@/features/generations/model/generation-record';
import { StorageConflictError } from '@/shared/model/errors';

/**
 * Completes a generation and deletes it.
 */
const deletedCompletion = Effect.gen(function* () {
  const fixture = yield* studio();
  const { ref } = yield* fixture.completed;
  yield* fixture.tool('compose_delete_generation', ref);

  return { fixture, ref };
});

/**
 * Fails the first deletion with a storage conflict and lets later deletions through.
 */
const failFirstDeletion = (fixture: Studio) => {
  const remove = fixture.bucket.delete.bind(fixture.bucket);
  vi.spyOn(fixture.bucket, 'delete')
    .mockRejectedValueOnce(StorageConflictError.make({ message: 'Temporary storage failure' }))
    .mockImplementation(remove);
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
      expect(isStored(fixture.bucket, resultKey(ref))).toBe(false);
    });
  });

  it.effect('purges saved prompts from the retained deletion marker', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* deletedCompletion;
      const marker = yield* storedEncoded(fixture.bucket, jobRecord(ref));
      expect(Array.sort(Struct.keys(marker), String.Order)).toStrictEqual(['created', 'deleted_at', 'draft_id', 'request_id', 'resolution', 'status']);
    });
  });

  it.effect('removes the generation from gallery listings', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* deletedCompletion;
      expect((yield* fixture.tool('compose_generations')).generations).toStrictEqual([]);
    });
  });

  it.effect('removes the generation from draft history', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* deletedCompletion;
      expect((yield* fixture.tool('compose_history', { draft_id: ref.draft_id })).generations).toStrictEqual([]);
    });
  });

  it.effect('prevents a reused deleted request ID from submitting another paid job', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* deletedCompletion;
      fixture.fetch.mockClear();
      yield* fixture.tool('compose_generate', ref);
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });

  it.effect('preserves draft reference images', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const before = yield* fixture.tool('compose_read', { draft_id: ref.draft_id });
      yield* fixture.tool('compose_delete_generation', ref);
      expect((yield* fixture.tool('compose_read', { draft_id: ref.draft_id })).images).toStrictEqual(before.images);
    });
  });

  it.effect('preserves an existing follow-up draft', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const child = yield* fixture.tool('compose_edit', { draft_id: ref.draft_id, instruction: 'Extend the hair', source_request_id: ref.request_id });
      yield* fixture.tool('compose_delete_generation', ref);
      const scene = yield* Effect.fromOption(Record.get((yield* fixture.tool('compose_read', { draft_id: child.id })).images, 'scene'));
      expect(scene.id).toMatch(/./u);
    });
  });

  it.effect('does not delete another user’s generation', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      yield* fixture.call('compose_delete_generation', ref, 'bob');
      expect(isStored(fixture.bucket, resultKey(ref))).toBe(true);
    });
  });

  it.effect('is safe to retry the same deletion', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* deletedCompletion;
      expect((yield* fixture.tool('compose_delete_generation', ref)).deleted).toBe(true);
    });
  });

  it.effect('can resume a deletion after a failed image purge', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      failFirstDeletion(fixture);
      yield* fixture.call('compose_delete_generation', ref);
      yield* fixture.tool('compose_delete_generation', ref);
      expect(isStored(fixture.bucket, resultKey(ref))).toBe(false);
    });
  });

  it.effect.each(['results', 'image', 'download'])('blocks the deleted generation’s /%s URL', (route) => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* deletedCompletion;
      expect((yield* fixture.get(generationPath(route, ref))).status).toBe(404);
    });
  });

  it.effect('prevents a concurrent conditional save from overwriting deletion', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.submitted;
      deleteBeforeReadySave(fixture, ref);
      MutableRef.set(fixture.state.ready, true);
      yield* fixture.call('compose_poll', ref);
      expect((yield* storedJson(fixture.bucket, jobRecord(ref))).status).toBe('Deleted');
    });
  });

  it.effect('does not contact BFL during deletion', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      fixture.fetch.mockClear();
      yield* fixture.tool('compose_delete_generation', ref);
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });
});
