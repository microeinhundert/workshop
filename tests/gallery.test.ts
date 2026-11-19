import { describe, it } from '@effect/vitest';
import { Array, Effect, MutableRef, Record, String, Struct } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { Generation } from '@/features/generations/model/generation';
import { StorageConflictError } from '@/shared/model/errors';

import { generationPath, jobKey, jobRecord, resultKey, viewUrl, type WireRef } from './helpers/addresses.ts';
import { beforeFirstPut, isStored, storedEncoded, storedJson, storeJson, writtenJson } from './helpers/bucket.ts';
import { readyAfter } from './helpers/provider.ts';
import { type Studio, studio } from './helpers/studio.ts';
import type { ToolSuccess } from './helpers/tool-results.ts';

/**
 * Number of jobs the pagination test stores, more than one gallery page holds.
 */
const PAGINATED_JOBS = 55;

/**
 * One entry of a gallery page.
 */
type GalleryEntry = ToolSuccess<'compose_generations'>['generations'][number];

/**
 * Draft ID of a gallery entry.
 */
const draftIdOf = (item: GalleryEntry) => {
  return item.draft_id;
};

/**
 * Distinct draft IDs of gallery entries, sorted.
 */
const distinctDraftIds = (items: readonly GalleryEntry[]) => {
  return Array.sort(Array.dedupe(Array.map(items, draftIdOf)), String.Order);
};

/**
 * Stores a pending job record for one numbered draft.
 */
const storePendingJob = (fixture: Studio, index: number) => {
  const draftId = `draft-${index}`;

  return storeJson(fixture.bucket, jobRecord({ draft_id: draftId, request_id: 'request' }), { created: '2026-01-01T00:00:00.000Z', draft_id: draftId, id: 'request', resolution: '2k', status: 'Pending' });
};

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

      return Effect.map(writtenJson(write, Generation), (record) => {
        return record.status === 'Ready';
      });
    },
    fixture.tool('compose_delete_generation', ref),
  );
};

describe('Generation gallery', () => {
  it.effect('lists generations from multiple drafts', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const first = yield* fixture.completed;
      const second = yield* fixture.completed;
      const page = yield* fixture.tool('compose_generations');
      expect(distinctDraftIds(page.generations)).toStrictEqual(Array.sort([first.ref.draft_id, second.ref.draft_id], String.Order));
    });
  });

  it.effect('paginates beyond the draft-list limit', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      yield* Effect.forEach(
        Array.range(0, PAGINATED_JOBS - 1),
        (index) => {
          return storePendingJob(fixture, index);
        },
        { concurrency: 1, discard: true },
      );

      const first = yield* fixture.tool('compose_generations');
      const second = yield* fixture.tool('compose_generations', { cursor: first.next_cursor });
      expect(distinctDraftIds(Array.appendAll(first.generations, second.generations))).toHaveLength(PAGINATED_JOBS);
    });
  });

  it.effect('isolates gallery entries by signed-in owner', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.completed;
      expect((yield* fixture.tool('compose_generations', {}, 'bob')).generations).toStrictEqual([]);
    });
  });

  it.effect('serves the gallery as a private HTML page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.get('/generations')).headers.get('cache-control')).toBe('private, no-store');
    });
  });

  it.effect('requires sign-in for the gallery page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.get('/generations', { user: null })).status).toBe(401);
    });
  });

  it.effect('links ready generations to their detail pages', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const { generations } = yield* fixture.tool('compose_generations');
      const card = yield* Effect.fromOption(Array.head(generations));
      expect(card.view_url).toBe(viewUrl(ref));
    });
  });

  it.effect('does not expose a preview link for unfinished jobs', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.submitted;
      const { generations } = yield* fixture.tool('compose_generations');
      const card = yield* Effect.fromOption(Array.head(generations));
      expect(card.image_url).toBeUndefined();
    });
  });

  it.effect('does not contact BFL while listing saved generations', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.completed;
      fixture.fetch.mockClear();
      yield* fixture.tool('compose_generations');
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });
});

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
      expect(Array.sort(Struct.keys(marker), String.Order)).toStrictEqual(['created', 'deleted_at', 'draft_id', 'id', 'resolution', 'status']);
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

  it.effect('prevents an in-flight poll from restoring a deleted image', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.submitted;
      fixture.fetch.mockImplementation(readyAfter(fixture.tool('compose_delete_generation', ref), fixture.state.result));
      yield* fixture.call('compose_poll', ref);
      expect(isStored(fixture.bucket, resultKey(ref))).toBe(false);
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

describe('Generation history preview links', () => {
  it.effect('uses the owning draft in history image links', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const history = yield* fixture.tool('compose_history', { draft_id: ref.draft_id });
      const entry = yield* Effect.fromOption(Array.head(history.generations));
      expect(entry.view_url).toBe(viewUrl(ref));
    });
  });
});
