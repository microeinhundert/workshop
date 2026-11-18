import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio } from './helpers/studio.mjs';
import { StorageConflictError } from '../worker/adapters/outbound/errors.ts';

const resultKey = (ref) => `users/alice/results/${ref.draft_id}/${ref.request_id}`;
const jobKey = (ref) => `users/alice/jobs/${ref.draft_id}/${ref.request_id}`;

describe('Generation gallery', () => {
  it('lists generations from multiple drafts', async (t) => {
    const f = studio(t);
    const first = await f.completed();
    const second = await f.completed();
    const page = await f.tool('compose_generations');
    assert.deepEqual(
      new Set(page.generations.map((item) => item.draft_id)),
      new Set([first.ref.draft_id, second.ref.draft_id]),
    );
  });

  it('paginates beyond the draft-list limit', async (t) => {
    const f = studio(t);
    for (let i = 0; i < 55; i++)
      await f.bucket.put(
        `users/alice/jobs/draft-${i}/request`,
        JSON.stringify({ id: 'request', draft_id: `draft-${i}`, status: 'Pending' }),
      );
    const first = await f.tool('compose_generations');
    const second = await f.tool('compose_generations', { cursor: first.next_cursor });
    assert.equal(
      new Set(
        [...first.generations, ...second.generations].map((item) => item.draft_id),
      ).size,
      55,
    );
  });

  it('isolates gallery entries by signed-in owner', async (t) => {
    const f = studio(t);
    await f.completed();
    assert.deepEqual((await f.tool('compose_generations', {}, 'bob')).generations, []);
  });

  it('serves the gallery as a private HTML page', async (t) => {
    const f = studio(t);
    const response = await f.request('/generations', { method: 'GET' });
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  });

  it('requires sign-in for the gallery page', async (t) => {
    assert.equal(
      (await studio(t).request('/generations', { method: 'GET', user: null })).status,
      401,
    );
  });

  it('links ready generations to their detail pages', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    assert.equal(
      (await f.tool('compose_generations')).generations[0].view_url,
      `https://test.example/results/${ref.draft_id}/${ref.request_id}`,
    );
  });

  it('does not expose a preview link for unfinished jobs', async (t) => {
    const f = studio(t);
    await f.submitted();
    assert.equal(
      (await f.tool('compose_generations')).generations[0].image_url,
      undefined,
    );
  });

  it('does not contact BFL while listing saved generations', async (t) => {
    const f = studio(t);
    await f.completed();
    f.fetch.mock.resetCalls();
    await f.tool('compose_generations');
    assert.equal(f.fetch.mock.callCount(), 0);
  });
});

describe('Individual generation deletion', () => {
  it('removes stored image bytes', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await f.tool('compose_delete_generation', ref);
    assert.equal(f.bucket.map.has(resultKey(ref)), false);
  });

  it('purges saved prompts from the retained deletion marker', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await f.tool('compose_delete_generation', ref);
    const job = await (await f.bucket.get(jobKey(ref))).json();
    assert.deepEqual(Object.keys(job).sort(), [
      'deleted_at',
      'draft_id',
      'id',
      'status',
    ]);
  });

  it('removes the generation from gallery listings', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await f.tool('compose_delete_generation', ref);
    assert.deepEqual((await f.tool('compose_generations')).generations, []);
  });

  it('removes the generation from draft history', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await f.tool('compose_delete_generation', ref);
    assert.deepEqual(
      (await f.tool('compose_history', { draft_id: ref.draft_id })).generations,
      [],
    );
  });

  it('prevents a reused deleted request ID from submitting another paid job', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await f.tool('compose_delete_generation', ref);
    f.fetch.mock.resetCalls();
    await f.tool('compose_generate', ref);
    assert.equal(f.fetch.mock.callCount(), 0);
  });

  it('preserves draft reference images', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const before = await f.tool('compose_read', { draft_id: ref.draft_id });
    await f.tool('compose_delete_generation', ref);
    const after = await f.tool('compose_read', { draft_id: ref.draft_id });
    assert.deepEqual(after.images, before.images);
  });

  it('preserves an existing follow-up draft', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const child = await f.tool('compose_edit', {
      draft_id: ref.draft_id,
      source_request_id: ref.request_id,
      instruction: 'Extend the hair',
    });
    await f.tool('compose_delete_generation', ref);
    assert.ok((await f.tool('compose_read', { draft_id: child.id })).images.scene.id);
  });

  it('does not delete another user’s generation', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await f.api('compose_delete_generation', ref, 'bob');
    assert.equal(f.bucket.map.has(resultKey(ref)), true);
  });

  it('is safe to retry the same deletion', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await f.tool('compose_delete_generation', ref);
    assert.equal((await f.tool('compose_delete_generation', ref)).deleted, true);
  });

  it('can resume a deletion after a failed image purge', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const original = f.bucket.delete.bind(f.bucket);
    let fail = true;
    t.mock.method(f.bucket, 'delete', async (key) => {
      if (fail) {
        fail = false;
        throw new StorageConflictError('Temporary storage failure');
      }
      return original(key);
    });
    await f.api('compose_delete_generation', ref);
    await f.tool('compose_delete_generation', ref);
    assert.equal(f.bucket.map.has(resultKey(ref)), false);
  });

  for (const route of ['results', 'image', 'download']) {
    it(`blocks the deleted generation’s /${route} URL`, async (t) => {
      const f = studio(t);
      const { ref } = await f.completed();
      await f.tool('compose_delete_generation', ref);
      assert.equal(
        (
          await f.request(`/${route}/${ref.draft_id}/${ref.request_id}`, {
            method: 'GET',
          })
        ).status,
        404,
      );
    });
  }

  it('deletes unshared legacy result files', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await f.bucket.put(`users/alice/results/${ref.request_id}`, f.state.result, {
      httpMetadata: { contentType: 'image/png' },
    });
    await f.tool('compose_delete_generation', ref);
    assert.equal(f.bucket.map.has(`users/alice/results/${ref.request_id}`), false);
  });

  it('preserves a legacy file still referenced by another generation', async (t) => {
    const f = studio(t);
    const first = await f.completed();
    const second = await f.completed();
    await f.bucket.put(`users/alice/results/${first.ref.request_id}`, f.state.result, {
      httpMetadata: { contentType: 'image/png' },
    });
    await f.bucket.delete(resultKey(second.ref));
    await f.tool('compose_delete_generation', first.ref);
    const response = await f.request(
      `/download/${second.ref.draft_id}/${second.ref.request_id}`,
      { method: 'GET' },
    );
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), f.state.result);
  });

  it('prevents an in-flight poll from restoring a deleted image', async (t) => {
    const f = studio(t);
    const { ref } = await f.submitted();
    f.fetch.mock.mockImplementation(async (url) => {
      if (String(url).includes('get_result'))
        return Response.json({
          status: 'Ready',
          result: { sample: 'https://delivery.bfl.ai/test.png' },
        });
      await f.tool('compose_delete_generation', ref);
      return new Response(f.state.result, { headers: { 'content-type': 'image/png' } });
    });
    await f.api('compose_poll', ref);
    assert.equal(f.bucket.map.has(resultKey(ref)), false);
  });

  it('prevents a concurrent conditional save from overwriting deletion', async (t) => {
    const f = studio(t);
    const { ref } = await f.submitted();
    const original = f.bucket.put.bind(f.bucket);
    let intercepted = false;
    t.mock.method(f.bucket, 'put', async (key, value, options) => {
      if (!intercepted && key === jobKey(ref) && JSON.parse(value).status === 'Ready') {
        intercepted = true;
        await f.tool('compose_delete_generation', ref);
      }
      return original(key, value, options);
    });
    f.state.ready = true;
    await f.api('compose_poll', ref);
    assert.equal((await (await f.bucket.get(jobKey(ref))).json()).status, 'Deleted');
  });

  it('does not contact BFL during deletion', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    f.fetch.mock.resetCalls();
    await f.tool('compose_delete_generation', ref);
    assert.equal(f.fetch.mock.callCount(), 0);
  });

  it('marks the deletion MCP tool as destructive', async (t) => {
    const f = studio(t);
    const tools = (await f.rpc('tools/list')).result.tools;
    assert.equal(
      tools.find((tool) => tool.name === 'compose_delete_generation').annotations
        .destructiveHint,
      true,
    );
  });
});

describe('Generation history preview links', () => {
  it('uses the owning draft in history image links', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const page = await f.tool('compose_history', { draft_id: ref.draft_id });
    assert.equal(
      page.generations[0].view_url,
      `https://test.example/results/${ref.draft_id}/${ref.request_id}`,
    );
  });
});
