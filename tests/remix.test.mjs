import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio } from './helpers/studio.mjs';

const deletion = (ref) =>
  `/actions/generations/${ref.draft_id}/${ref.request_id}/delete`;
const form = (fields = {}) => new URLSearchParams(fields);

describe('Remix page and action boundaries', () => {
  it('server-renders saved generations before browser hydration', async (t) => {
    const f = studio(t);
    await f.completed();
    const page = await f.request('/generations', { method: 'GET' });
    assert.match(await page.text(), /Person composition/);
  });
  it('serves a standards-mode HTML document', async (t) => {
    const response = await studio(t).request('/generations', { method: 'GET' });
    assert.match(await response.text(), /^<!doctype html>/i);
  });
  it('shares its CSP nonce between scripts and styles for frame navigation', async (t) => {
    const f = studio(t);
    const page = await f.request('/generations', { method: 'GET' });
    const policy = page.headers.get('content-security-policy');
    const script = policy.match(/script-src[^;]*'nonce-([^']+)'/)[1];
    const style = policy.match(/style-src[^;]*'nonce-([^']+)'/)[1];
    assert.equal(style, script);
  });
  it('rejects a cross-origin deletion form', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const response = await f.request(deletion(ref), {
      body: form(),
      requestOrigin: 'https://untrusted.example',
    });
    assert.equal(response.status, 403);
  });
  it('preserves a generation after a cross-origin deletion attempt', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await f.request(deletion(ref), {
      body: form(),
      requestOrigin: 'https://untrusted.example',
    });
    assert.equal((await f.tool('compose_result', ref)).result.available, true);
  });
  it('requires authentication for a deletion form', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const response = await f.request(deletion(ref), { body: form(), user: null });
    assert.notEqual(response.status, 200);
  });
  it('does not delete another owner’s generation through a form', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await f.request(deletion(ref), { body: form(), user: 'bob' });
    assert.equal((await f.tool('compose_result', ref)).result.available, true);
  });
  it('never mutates a generation through GET', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await f.request(deletion(ref), { method: 'GET' });
    assert.equal((await f.tool('compose_result', ref)).result.available, true);
  });
  it('deletes the selected generation through its native form action', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await f.request(deletion(ref), { body: form({ returnTo: '/generations' }) });
    assert.equal((await f.api('compose_result', ref)).status, 400);
  });
  it('preserves the draft when a native form deletes a generation', async (t) => {
    const f = studio(t);
    const { draft, ref } = await f.completed();
    await f.request(deletion(ref), { body: form({ returnTo: '/generations' }) });
    assert.equal((await f.tool('compose_read', { draft_id: draft.id })).id, draft.id);
  });
  it('returns to the parent group after deleting one of its images', async (t) => {
    const f = studio(t);
    const { ref } = await f.prepared();
    const group = await f.tool('compose_generate_bulk', { ...ref, count: 2 });
    const returnTo = `/batches/${ref.draft_id}/${ref.request_id}`;
    const response = await f.request(deletion(group.items[0]), {
      body: form({ returnTo }),
    });
    assert.equal(response.headers.get('location'), returnTo);
  });
  it('does not allow a deletion return URL to redirect to another site', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const response = await f.request(deletion(ref), {
      body: form({ returnTo: 'https://untrusted.example/' }),
    });
    const location = response.headers.get('location');
    assert.ok(
      !location ||
        new URL(location, 'https://test.example').origin === 'https://test.example',
    );
  });
  it('does not submit queued paid work from the group polling action', async (t) => {
    const f = studio(t);
    const { ref } = await f.prepared();
    await f.tool('compose_generate_bulk', { ...ref, count: 4 });
    f.fetch.mock.resetCalls();
    await f.request(`/batches/${ref.draft_id}/${ref.request_id}`, {
      body: form({ poll_cursor: '0' }),
    });
    assert.equal(f.requests('/flux-3-image').length, 0);
  });
});
