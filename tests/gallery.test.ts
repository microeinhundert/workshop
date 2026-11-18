import { describe, expect, it, vi } from 'vite-plus/test';

import { StorageConflictError } from '@/shared/model/errors';

import { studio } from './helpers/studio.ts';

type Ref = Record<'draft_id' | 'request_id', string>;

type Fixture = ReturnType<typeof studio>;

type StoredValue = ArrayBuffer | string | Uint8Array;

const resultKey = (ref: Ref) => {
  return `users/alice/results/${ref.draft_id}/${ref.request_id}`;
};

const jobKey = (ref: Ref) => {
  return `users/alice/jobs/${ref.draft_id}/${ref.request_id}`;
};

const draftIdOf = (item: any) => {
  return item.draft_id;
};

const urlOf = (input: RequestInfo | URL) => {
  if (input instanceof Request) {
    return input.url;
  }
  if (input instanceof URL) {
    return input.href;
  }
  return input;
};

const textOf = (value: StoredValue) => {
  if (typeof value === 'string') {
    return value;
  }
  return new TextDecoder().decode(value);
};

const storedJson = async (fixture: Fixture, key: string) => {
  const stored = await fixture.bucket.get(key);
  if (stored === null) {
    throw new Error(`Missing stored object: ${key}`);
  }
  return (await stored.json()) as Record<string, unknown>;
};

/** Fails the first deletion with a storage conflict and lets later deletions through. */
const failingFirstDeletion = (fixture: Fixture) => {
  const original = fixture.bucket.delete.bind(fixture.bucket);
  let shouldFail = true;
  return async (key: string) => {
    if (shouldFail) {
      shouldFail = false;
      throw new StorageConflictError('Temporary storage failure');
    }
    await original(key);
  };
};

/** Reports a ready result, then deletes the generation before its image download completes. */
const deletingBeforeDownload = (fixture: Fixture, ref: Ref) => {
  return async (input: RequestInfo | URL) => {
    if (urlOf(input).includes('get_result')) {
      return await Promise.resolve(
        Response.json({
          result: { sample: 'https://delivery.bfl.ai/test.png' },
          status: 'Ready',
        }),
      );
    }
    await fixture.tool('compose_delete_generation', ref);
    return new Response(fixture.state.result, { headers: { 'content-type': 'image/png' } });
  };
};

/** Deletes the generation just before the poll writes its Ready job record. */
const deletingBeforeReadySave = (fixture: Fixture, ref: Ref) => {
  const original = fixture.bucket.put.bind(fixture.bucket);
  let intercepted = false;
  return async (key: string, value: StoredValue, options?: Parameters<typeof original>[2]) => {
    if (!intercepted && key === jobKey(ref) && JSON.parse(textOf(value)).status === 'Ready') {
      intercepted = true;
      await fixture.tool('compose_delete_generation', ref);
    }
    return await original(key, value, options);
  };
};

describe('Generation gallery', () => {
  it('lists generations from multiple drafts', async () => {
    const fixture = studio();
    const first = await fixture.completed();
    const second = await fixture.completed();
    const page = await fixture.tool('compose_generations');
    expect(new Set(page.generations.map(draftIdOf))).toStrictEqual(new Set([first.ref.draft_id, second.ref.draft_id]));
  });

  it('paginates beyond the draft-list limit', async () => {
    const fixture = studio();
    for (let index = 0; index < 55; index++) {
      await fixture.bucket.put(`users/alice/jobs/draft-${index}/request`, JSON.stringify({ draft_id: `draft-${index}`, id: 'request', status: 'Pending' }));
    }
    const first = await fixture.tool('compose_generations');
    const second = await fixture.tool('compose_generations', { cursor: first.next_cursor });
    expect(new Set([...first.generations, ...second.generations].map(draftIdOf)).size).toBe(55);
  });

  it('isolates gallery entries by signed-in owner', async () => {
    const fixture = studio();
    await fixture.completed();
    expect((await fixture.tool('compose_generations', {}, 'bob')).generations).toStrictEqual([]);
  });

  it('serves the gallery as a private HTML page', async () => {
    const fixture = studio();
    const response = await fixture.request('/generations', { method: 'GET' });
    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });

  it('requires sign-in for the gallery page', async () => {
    const response = await studio().request('/generations', { method: 'GET', user: null });
    expect(response.status).toBe(401);
  });

  it('links ready generations to their detail pages', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect((await fixture.tool('compose_generations')).generations[0].view_url).toBe(`https://test.example/results/${ref.draft_id}/${ref.request_id}`);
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
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.tool('compose_delete_generation', ref);
    expect(fixture.bucket.objects.has(resultKey(ref))).toBe(false);
  });

  it('purges saved prompts from the retained deletion marker', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.tool('compose_delete_generation', ref);
    const job = await storedJson(fixture, jobKey(ref));
    expect(Object.keys(job).toSorted()).toStrictEqual(['deleted_at', 'draft_id', 'id', 'status']);
  });

  it('removes the generation from gallery listings', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.tool('compose_delete_generation', ref);
    expect((await fixture.tool('compose_generations')).generations).toStrictEqual([]);
  });

  it('removes the generation from draft history', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.tool('compose_delete_generation', ref);
    expect((await fixture.tool('compose_history', { draft_id: ref.draft_id })).generations).toStrictEqual([]);
  });

  it('prevents a reused deleted request ID from submitting another paid job', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.tool('compose_delete_generation', ref);
    fixture.fetch.mockClear();
    await fixture.tool('compose_generate', ref);
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('preserves draft reference images', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const before = await fixture.tool('compose_read', { draft_id: ref.draft_id });
    await fixture.tool('compose_delete_generation', ref);
    const after = await fixture.tool('compose_read', { draft_id: ref.draft_id });
    expect(after.images).toStrictEqual(before.images);
  });

  it('preserves an existing follow-up draft', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const child = await fixture.tool('compose_edit', {
      draft_id: ref.draft_id,
      instruction: 'Extend the hair',
      source_request_id: ref.request_id,
    });
    await fixture.tool('compose_delete_generation', ref);
    expect((await fixture.tool('compose_read', { draft_id: child.id })).images.scene.id).toMatch(/./u);
  });

  it('does not delete another user’s generation', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.api('compose_delete_generation', ref, 'bob');
    expect(fixture.bucket.objects.has(resultKey(ref))).toBe(true);
  });

  it('is safe to retry the same deletion', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.tool('compose_delete_generation', ref);
    expect((await fixture.tool('compose_delete_generation', ref)).deleted).toBe(true);
  });

  it('can resume a deletion after a failed image purge', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const interceptedDelete = failingFirstDeletion(fixture);
    vi.spyOn(fixture.bucket, 'delete').mockImplementation(interceptedDelete);
    await fixture.api('compose_delete_generation', ref);
    await fixture.tool('compose_delete_generation', ref);
    expect(fixture.bucket.objects.has(resultKey(ref))).toBe(false);
  });

  it.each(['results', 'image', 'download'])('blocks the deleted generation’s /%s URL', async (route) => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.tool('compose_delete_generation', ref);
    const response = await fixture.request(`/${route}/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    expect(response.status).toBe(404);
  });

  it('deletes unshared legacy result files', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.bucket.put(`users/alice/results/${ref.request_id}`, fixture.state.result, {
      httpMetadata: { contentType: 'image/png' },
    });
    await fixture.tool('compose_delete_generation', ref);
    expect(fixture.bucket.objects.has(`users/alice/results/${ref.request_id}`)).toBe(false);
  });

  it('preserves a legacy file still referenced by another generation', async () => {
    const fixture = studio();
    const first = await fixture.completed();
    const second = await fixture.completed();
    await fixture.bucket.put(`users/alice/results/${first.ref.request_id}`, fixture.state.result, {
      httpMetadata: { contentType: 'image/png' },
    });
    await fixture.bucket.delete(resultKey(second.ref));
    await fixture.tool('compose_delete_generation', first.ref);
    const response = await fixture.request(`/download/${second.ref.draft_id}/${second.ref.request_id}`, { method: 'GET' });
    expect(new Uint8Array(await response.arrayBuffer())).toStrictEqual(fixture.state.result);
  });

  it('prevents an in-flight poll from restoring a deleted image', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    fixture.fetch.mockImplementation(deletingBeforeDownload(fixture, ref));
    await fixture.api('compose_poll', ref);
    expect(fixture.bucket.objects.has(resultKey(ref))).toBe(false);
  });

  it('prevents a concurrent conditional save from overwriting deletion', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    const interceptedPut = deletingBeforeReadySave(fixture, ref);
    vi.spyOn(fixture.bucket, 'put').mockImplementation(interceptedPut);
    fixture.state.ready = true;
    await fixture.api('compose_poll', ref);
    expect((await storedJson(fixture, jobKey(ref))).status).toBe('Deleted');
  });

  it('does not contact BFL during deletion', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    fixture.fetch.mockClear();
    await fixture.tool('compose_delete_generation', ref);
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('marks the deletion MCP tool as destructive', async () => {
    const fixture = studio();
    const { tools } = (await fixture.rpc('tools/list')).result;
    const deletion = tools.find((tool: any) => {
      return tool.name === 'compose_delete_generation';
    });
    expect(deletion.annotations.destructiveHint).toBe(true);
  });
});

describe('Generation history preview links', () => {
  it('uses the owning draft in history image links', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const page = await fixture.tool('compose_history', { draft_id: ref.draft_id });
    expect(page.generations[0].view_url).toBe(`https://test.example/results/${ref.draft_id}/${ref.request_id}`);
  });
});
