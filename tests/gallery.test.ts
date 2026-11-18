import { Array, MutableRef, Record, Schema, String } from 'effect';
import { describe, expect, it, vi } from 'vite-plus/test';

import { StorageConflictError } from '@/shared/model/errors';

import { generationPath, jobKey, resultKey, viewUrl, type WireRef } from './helpers/addresses.ts';
import { beforeFirstPut, isStored, storedJson, writtenJson } from './helpers/bucket.ts';
import { readyAfter } from './helpers/provider.ts';
import { type Studio, studio } from './helpers/studio.ts';

/**
 * Encodes a stored job record as the JSON text Studio writes.
 */
const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Json));

/**
 * Number of legacy jobs the pagination test stores, more than one gallery page holds.
 */
const PAGINATED_JOBS = 55;

/**
 * Draft ID of a gallery entry.
 */
const draftIdOf = (item: any) => {
  return item.draft_id;
};

/**
 * Distinct draft IDs of gallery entries, sorted.
 */
const distinctDraftIds = (items: readonly any[]) => {
  return Array.sort(Array.dedupe(Array.map(items, draftIdOf)), String.Order);
};

/**
 * Stores a pending legacy job record for one numbered draft.
 */
const storePendingJob = async (fixture: Studio, index: number) => {
  const draftId = `draft-${index}`;
  await fixture.bucket.put(jobKey({ draft_id: draftId, request_id: 'request' }), encodeJson({ draft_id: draftId, id: 'request', status: 'Pending' }));
};

/**
 * Completes a generation and deletes it.
 */
const deletedCompletion = async () => {
  const fixture = studio();
  const { ref } = await fixture.completed();
  await fixture.tool('compose_delete_generation', ref);

  return { fixture, ref };
};

/**
 * Stores a legacy, draft-less result file for a request.
 */
const storeLegacyResult = async (fixture: Studio, requestId: string) => {
  await fixture.bucket.put(`users/alice/results/${requestId}`, fixture.state.result, { httpMetadata: { contentType: 'image/png' } });
};

/**
 * Fails the first deletion with a storage conflict and lets later deletions through.
 */
const failFirstDeletion = (fixture: Studio) => {
  const remove = fixture.bucket.delete.bind(fixture.bucket);
  vi.spyOn(fixture.bucket, 'delete').mockRejectedValueOnce(new StorageConflictError('Temporary storage failure')).mockImplementation(remove);
};

/**
 * Deletes the generation just before the poll writes its Ready job record.
 */
const deleteBeforeReadySave = (fixture: Studio, ref: WireRef) => {
  beforeFirstPut(
    fixture.bucket,
    (write) => {
      return write.key === jobKey(ref) && writtenJson(write).status === 'Ready';
    },
    async () => {
      return await fixture.tool('compose_delete_generation', ref);
    },
  );
};

describe('Generation gallery', () => {
  it('lists generations from multiple drafts', async () => {
    const fixture = studio();
    const first = await fixture.completed();
    const second = await fixture.completed();
    const page = await fixture.tool('compose_generations');
    expect(distinctDraftIds(page.generations)).toStrictEqual(Array.sort([first.ref.draft_id, second.ref.draft_id], String.Order));
  });

  it('paginates beyond the draft-list limit', async () => {
    const fixture = studio();

    for (const index of Array.range(0, PAGINATED_JOBS - 1)) {
      await storePendingJob(fixture, index);
    }

    const first = await fixture.tool('compose_generations');
    const second = await fixture.tool('compose_generations', { cursor: first.next_cursor });
    expect(distinctDraftIds(Array.appendAll(first.generations, second.generations))).toHaveLength(PAGINATED_JOBS);
  });

  it('isolates gallery entries by signed-in owner', async () => {
    const fixture = studio();
    await fixture.completed();
    expect((await fixture.tool('compose_generations', {}, 'bob')).generations).toStrictEqual([]);
  });

  it('serves the gallery as a private HTML page', async () => {
    expect((await studio().get('/generations')).headers.get('cache-control')).toBe('private, no-store');
  });

  it('requires sign-in for the gallery page', async () => {
    expect((await studio().get('/generations', { user: null })).status).toBe(401);
  });

  it('links ready generations to their detail pages', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect((await fixture.tool('compose_generations')).generations[0].view_url).toBe(viewUrl(ref));
  });

  it('does not expose a preview link for unfinished jobs', async () => {
    const fixture = studio();
    await fixture.submitted();
    expect((await fixture.tool('compose_generations')).generations[0].image_url).toBeUndefined();
  });

  it('does not contact BFL while listing saved generations', async () => {
    const fixture = studio();
    await fixture.completed();
    fixture.fetch.mockClear();
    await fixture.tool('compose_generations');
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });
});

describe('Individual generation deletion', () => {
  it('removes stored image bytes', async () => {
    const { fixture, ref } = await deletedCompletion();
    expect(isStored(fixture.bucket, resultKey(ref))).toBe(false);
  });

  it('purges saved prompts from the retained deletion marker', async () => {
    const { fixture, ref } = await deletedCompletion();
    expect(Array.sort(Record.keys(await storedJson(fixture.bucket, jobKey(ref))), String.Order)).toStrictEqual(['deleted_at', 'draft_id', 'id', 'status']);
  });

  it('removes the generation from gallery listings', async () => {
    const { fixture } = await deletedCompletion();
    expect((await fixture.tool('compose_generations')).generations).toStrictEqual([]);
  });

  it('removes the generation from draft history', async () => {
    const { fixture, ref } = await deletedCompletion();
    expect((await fixture.tool('compose_history', { draft_id: ref.draft_id })).generations).toStrictEqual([]);
  });

  it('prevents a reused deleted request ID from submitting another paid job', async () => {
    const { fixture, ref } = await deletedCompletion();
    fixture.fetch.mockClear();
    await fixture.tool('compose_generate', ref);
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('preserves draft reference images', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const before = await fixture.tool('compose_read', { draft_id: ref.draft_id });
    await fixture.tool('compose_delete_generation', ref);
    expect((await fixture.tool('compose_read', { draft_id: ref.draft_id })).images).toStrictEqual(before.images);
  });

  it('preserves an existing follow-up draft', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const child = await fixture.tool('compose_edit', { draft_id: ref.draft_id, instruction: 'Extend the hair', source_request_id: ref.request_id });
    await fixture.tool('compose_delete_generation', ref);
    expect((await fixture.tool('compose_read', { draft_id: child.id })).images.scene.id).toMatch(/./u);
  });

  it('does not delete another user’s generation', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.api('compose_delete_generation', ref, 'bob');
    expect(isStored(fixture.bucket, resultKey(ref))).toBe(true);
  });

  it('is safe to retry the same deletion', async () => {
    const { fixture, ref } = await deletedCompletion();
    expect((await fixture.tool('compose_delete_generation', ref)).deleted).toBe(true);
  });

  it('can resume a deletion after a failed image purge', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    failFirstDeletion(fixture);
    await fixture.api('compose_delete_generation', ref);
    await fixture.tool('compose_delete_generation', ref);
    expect(isStored(fixture.bucket, resultKey(ref))).toBe(false);
  });

  it.each(['results', 'image', 'download'])('blocks the deleted generation’s /%s URL', async (route) => {
    const { fixture, ref } = await deletedCompletion();
    expect((await fixture.get(generationPath(route, ref))).status).toBe(404);
  });

  it('deletes unshared legacy result files', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await storeLegacyResult(fixture, ref.request_id);
    await fixture.tool('compose_delete_generation', ref);
    expect(isStored(fixture.bucket, `users/alice/results/${ref.request_id}`)).toBe(false);
  });

  it('preserves a legacy file still referenced by another generation', async () => {
    const fixture = studio();
    const first = await fixture.completed();
    const second = await fixture.completed();
    await storeLegacyResult(fixture, first.ref.request_id);
    await fixture.bucket.delete(resultKey(second.ref));
    await fixture.tool('compose_delete_generation', first.ref);
    const response = await fixture.get(generationPath('download', second.ref));
    expect(new Uint8Array(await response.arrayBuffer())).toStrictEqual(fixture.state.result);
  });

  it('prevents an in-flight poll from restoring a deleted image', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    fixture.fetch.mockImplementation(
      readyAfter(async () => {
        return await fixture.tool('compose_delete_generation', ref);
      }, fixture.state.result),
    );
    await fixture.api('compose_poll', ref);
    expect(isStored(fixture.bucket, resultKey(ref))).toBe(false);
  });

  it('prevents a concurrent conditional save from overwriting deletion', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    deleteBeforeReadySave(fixture, ref);
    MutableRef.set(fixture.state.ready, true);
    await fixture.api('compose_poll', ref);
    expect((await storedJson(fixture.bucket, jobKey(ref))).status).toBe('Deleted');
  });

  it('does not contact BFL during deletion', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    fixture.fetch.mockClear();
    await fixture.tool('compose_delete_generation', ref);
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('marks the deletion MCP tool as destructive', async () => {
    const { tools } = (await studio().rpc('tools/list')).result;
    expect(tools).toContainEqual(expect.objectContaining({ annotations: expect.objectContaining({ destructiveHint: true }), name: 'compose_delete_generation' }));
  });
});

describe('Generation history preview links', () => {
  it('uses the owning draft in history image links', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect((await fixture.tool('compose_history', { draft_id: ref.draft_id })).generations[0].view_url).toBe(viewUrl(ref));
  });
});
