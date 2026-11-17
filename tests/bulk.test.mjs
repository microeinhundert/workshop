import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio } from './helpers/studio.mjs';

async function setup(t, count = 4) {
  const fixture = studio(t);
  const { ref } = await fixture.prepared();
  const args = { draft_id: ref.draft_id, request_id: 'bulk-request', count };
  const group = await fixture.tool('compose_generate_bulk', args);
  return {
    ...fixture,
    args,
    group,
    ref: { draft_id: args.draft_id, request_id: args.request_id },
  };
}

describe('User-requested bulk submission', () => {
  it('creates exactly the requested number of stable slots', async (t) => {
    const f = await setup(t, 7);
    assert.equal(new Set(f.group.items.map((item) => item.request_id)).size, 7);
  });
  it('bounds paid submission work per call', async (t) => {
    const f = await setup(t, 7);
    assert.equal(f.requests('/flux-3-image').length, 3);
  });
  it('continues only the remaining slots with the same group ID', async (t) => {
    const f = await setup(t, 4);
    await f.tool('compose_generate_bulk', f.args);
    assert.equal(f.requests('/flux-3-image').length, 4);
  });
  it('does not submit again after every requested slot exists', async (t) => {
    const f = await setup(t, 2);
    await f.tool('compose_generate_bulk', f.args);
    assert.equal(f.requests('/flux-3-image').length, 2);
  });
  it('keeps child IDs stable when a submission call is repeated', async (t) => {
    const f = await setup(t);
    const repeated = await f.tool('compose_generate_bulk', f.args);
    assert.deepEqual(
      repeated.items.map((item) => item.request_id),
      f.group.items.map((item) => item.request_id),
    );
  });
  it('prevents direct single-job submission of a reserved queued member', async (t) => {
    const f = await setup(t, 4);
    f.fetch.mock.resetCalls();
    await f.api('compose_generate', f.group.items.at(-1));
    assert.equal(f.fetch.mock.callCount(), 0);
  });
  it('rejects changing the count of an existing group', async (t) => {
    const f = await setup(t, 2);
    f.fetch.mock.resetCalls();
    await f.api('compose_generate_bulk', { ...f.args, count: 3 });
    assert.equal(f.fetch.mock.callCount(), 0);
  });
  for (const count of [undefined, 0, -1, 1.5, 51, '4']) {
    it(`rejects invalid count ${String(count)} before making a provider request`, async (t) => {
      const f = studio(t);
      const { ref } = await f.prepared();
      f.fetch.mock.resetCalls();
      const response = await f.api('compose_generate_bulk', { ...ref, count });
      assert.equal(response.status, 400);
      assert.equal(f.fetch.mock.callCount(), 0);
    });
  }
  it('preserves the original resolution for later slots after the draft changes', async (t) => {
    const f = await setup(t, 4);
    await f.tool('compose_update', { draft_id: f.ref.draft_id, resolution: '4k' });
    await f.tool('compose_generate_bulk', f.args);
    const requests = f.requests('/flux-3-image');
    assert.deepEqual(
      requests.map((call) => JSON.parse(call.arguments[1].body).resolution),
      ['2k', '2k', '2k', '2k'],
    );
  });
  it('does not overwrite subsequent draft edits when resuming a batch', async (t) => {
    const f = await setup(t, 4);
    await f.tool('compose_update', { draft_id: f.ref.draft_id, resolution: '4k' });
    await f.tool('compose_generate_bulk', f.args);
    assert.equal(
      (await f.tool('compose_read', { draft_id: f.ref.draft_id })).resolution,
      '4k',
    );
  });
  it('deduplicates concurrent submission calls', async (t) => {
    const f = studio(t);
    const { ref } = await f.prepared();
    const args = { ...ref, count: 3 };
    await Promise.all([
      f.tool('compose_generate_bulk', args),
      f.tool('compose_generate_bulk', args),
    ]);
    assert.equal(f.requests('/flux-3-image').length, 3);
  });
  it('does not retry an uncertain individual submission', async (t) => {
    const f = await setup(t, 4);
    const original = globalThis.fetch;
    f.fetch.mock.mockImplementation(async (url, init) => {
      if (String(url).includes('/flux-3-image'))
        throw new TypeError('Lost submission response');
      return original(url, init);
    });
    await f.tool('compose_generate_bulk', f.args);
    f.fetch.mock.resetCalls();
    await f.tool('compose_generate_bulk', f.args);
    assert.equal(f.fetch.mock.callCount(), 0);
  });
  it('authorizes ownership before submitting a batch', async (t) => {
    const f = await setup(t, 4);
    f.fetch.mock.resetCalls();
    await f.api('compose_generate_bulk', f.args, 'bob');
    assert.equal(f.fetch.mock.callCount(), 0);
  });
});

describe('Bulk progress and grouping', () => {
  it('lists one group instead of its individual members', async (t) => {
    const f = await setup(t, 3);
    const page = await f.tool('compose_generations');
    assert.deepEqual(
      page.generations.map((item) => item.kind),
      ['bulk'],
    );
  });
  it('groups draft history as well as the library', async (t) => {
    const f = await setup(t, 3);
    const page = await f.tool('compose_history', { draft_id: f.ref.draft_id });
    assert.equal(page.generations.length, 1);
  });
  it('gives the group one detail page URL', async (t) => {
    const f = await setup(t);
    assert.equal(
      f.group.view_url,
      `https://test.example/batches/${f.ref.draft_id}/${f.ref.request_id}`,
    );
  });
  it('does not contact BFL when reading bulk status', async (t) => {
    const f = await setup(t);
    f.fetch.mock.resetCalls();
    await f.tool('compose_bulk_status', f.ref);
    assert.equal(f.fetch.mock.callCount(), 0);
  });
  it('never submits queued slots while polling', async (t) => {
    const f = await setup(t, 4);
    f.fetch.mock.resetCalls();
    await f.tool('compose_poll_bulk', f.ref);
    assert.equal(f.requests('/flux-3-image').length, 0);
  });
  it('records successful member results independently', async (t) => {
    const f = await setup(t, 3);
    f.state.ready = true;
    const state = await f.tool('compose_poll_bulk', f.ref);
    assert.equal(state.counts.ready, 3);
  });
  it('advances through more than one polling window', async (t) => {
    const f = await setup(t, 6);
    await f.tool('compose_generate_bulk', f.args);
    f.state.ready = true;
    const first = await f.tool('compose_poll_bulk', f.ref);
    const second = await f.tool('compose_poll_bulk', {
      ...f.ref,
      poll_cursor: first.next_poll_cursor,
    });
    assert.equal(second.counts.ready, 6);
  });
  it('preserves successful items when one provider status check fails', async (t) => {
    const f = await setup(t, 3);
    let checks = 0;
    f.fetch.mock.mockImplementation(async (url) => {
      if (String(url).includes('get_result')) {
        if (++checks === 1) return new Response('', { status: 429 });
        return Response.json({
          status: 'Ready',
          result: { sample: 'https://delivery.bfl.ai/test.png' },
        });
      }
      return new Response(f.state.result, { headers: { 'content-type': 'image/png' } });
    });
    const state = await f.tool('compose_poll_bulk', f.ref);
    assert.equal(state.counts.ready, 2);
  });
  it('keeps bulk prompts out of repeated MCP progress payloads', async (t) => {
    const f = await setup(t);
    const response = await f.call('compose_bulk_status', f.ref);
    assert.equal(response.structuredContent.prompt_details, undefined);
  });
  it('offers an untouched original download for each ready member', async (t) => {
    const f = await setup(t, 1);
    f.state.ready = true;
    const state = await f.tool('compose_poll_bulk', f.ref);
    const response = await f.request(new URL(state.items[0].download_url).pathname, {
      method: 'GET',
    });
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), f.state.result);
  });
  it('makes the first ready item the group cover', async (t) => {
    const f = await setup(t, 1);
    f.state.ready = true;
    const state = await f.tool('compose_poll_bulk', f.ref);
    const page = await f.tool('compose_generations');
    assert.ok(page.generations[0].image_url.includes(state.items[0].request_id));
  });
  it('renders a private shared detail page', async (t) => {
    const f = await setup(t);
    const response = await f.request(new URL(f.group.view_url).pathname, {
      method: 'GET',
    });
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  });
  it('does not let another user open the group page', async (t) => {
    const f = await setup(t);
    const response = await f.request(new URL(f.group.view_url).pathname, {
      method: 'GET',
      user: 'bob',
    });
    assert.equal(response.status, 400);
  });
  it('rejects treating a group ID as an individual generation', async (t) => {
    const f = await setup(t);
    f.fetch.mock.resetCalls();
    await f.api('compose_generate', f.ref);
    assert.equal(f.fetch.mock.callCount(), 0);
  });
});

describe('Bulk deletion', () => {
  it('removes a whole group from the library', async (t) => {
    const f = await setup(t);
    await f.tool('compose_delete_bulk', f.ref);
    assert.deepEqual((await f.tool('compose_generations')).generations, []);
  });
  it('does not submit previously queued items after a group is deleted', async (t) => {
    const f = await setup(t, 4);
    await f.tool('compose_delete_bulk', f.ref);
    f.fetch.mock.resetCalls();
    await f.api('compose_generate_bulk', f.args);
    assert.equal(f.fetch.mock.callCount(), 0);
  });
  it('rechecks group deletion after claiming a child and before paying for it', async (t) => {
    const f = await setup(t, 4);
    const queued = f.group.items.at(-1);
    const original = f.bucket.put.bind(f.bucket);
    let intercepted = false;
    t.mock.method(f.bucket, 'put', async (key, value, options) => {
      const written = await original(key, value, options);
      if (
        !intercepted &&
        key.endsWith('/' + queued.request_id) &&
        JSON.parse(value).status === 'Submitting'
      ) {
        intercepted = true;
        await f.tool('compose_delete_bulk', f.ref);
      }
      return written;
    });
    f.fetch.mock.resetCalls();
    await f.api('compose_generate_bulk', f.args);
    assert.equal(f.requests('/flux-3-image').length, 0);
  });
  it('reserves even the unsubmitted member IDs on group deletion', async (t) => {
    const f = await setup(t, 4);
    await f.tool('compose_delete_bulk', f.ref);
    f.fetch.mock.resetCalls();
    const queued = f.group.items.at(-1);
    await f.tool('compose_generate', {
      draft_id: queued.draft_id,
      request_id: queued.request_id,
    });
    assert.equal(f.fetch.mock.callCount(), 0);
  });
  it('allows retrying a group deletion', async (t) => {
    const f = await setup(t);
    await f.tool('compose_delete_bulk', f.ref);
    assert.equal((await f.tool('compose_delete_bulk', f.ref)).deleted, true);
  });
  it('retains the group when an individual member is deleted', async (t) => {
    const f = await setup(t, 2);
    await f.tool('compose_delete_generation', f.group.items[0]);
    assert.equal((await f.tool('compose_generations')).generations.length, 1);
  });
  it('reports an individual deletion inside the group', async (t) => {
    const f = await setup(t, 2);
    await f.tool('compose_delete_generation', f.group.items[0]);
    assert.equal((await f.tool('compose_bulk_status', f.ref)).counts.deleted, 1);
  });
  it('removes every saved member image on group deletion', async (t) => {
    const f = await setup(t, 2);
    f.state.ready = true;
    await f.tool('compose_poll_bulk', f.ref);
    await f.tool('compose_delete_bulk', f.ref);
    const keys = [...f.bucket.map.keys()].filter((key) =>
      key.startsWith('users/alice/results/'),
    );
    assert.deepEqual(keys, []);
  });
  it('does not let a late poll restore a deleted group member', async (t) => {
    const f = await setup(t, 1);
    f.fetch.mock.mockImplementation(async (url) => {
      if (String(url).includes('get_result'))
        return Response.json({
          status: 'Ready',
          result: { sample: 'https://delivery.bfl.ai/test.png' },
        });
      await f.tool('compose_delete_bulk', f.ref);
      return new Response(f.state.result, { headers: { 'content-type': 'image/png' } });
    });
    await f.api('compose_poll_bulk', f.ref);
    assert.deepEqual((await f.tool('compose_generations')).generations, []);
  });
});
