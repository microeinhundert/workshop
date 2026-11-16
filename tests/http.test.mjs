import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio, testKey } from './helpers/studio.mjs';

describe('HTTP authentication', () => {
  it('rejects a tool request without a signed-in user', async (t) => {
    const f = studio(t);
    assert.equal((await f.api('compose_create', {}, null)).status, 400);
  });

  it('rejects cross-origin credential changes', async (t) => {
    const f = studio(t);
    const response = await f.request('/api/connect', {
      requestOrigin: 'https://evil.example',
      body: { key: testKey },
    });
    assert.equal(response.status, 403);
  });

  it('rejects access to another user’s draft', async (t) => {
    const f = studio(t);
    const draft = await f.tool('compose_create');
    assert.equal(
      (await f.api('compose_read', { draft_id: draft.id }, 'bob')).status,
      400,
    );
  });
});

describe('BFL credentials', () => {
  it('stores the key encrypted', async (t) => {
    const f = studio(t);
    await f.connect();
    const stored = new TextDecoder().decode(
      f.bucket.map.get('users/alice/credential').data,
    );
    assert.ok(!stored.includes(testKey));
  });

  it('reports a successfully saved connection', async (t) => {
    const f = studio(t);
    await f.connect();
    assert.equal((await f.tool('compose_status')).connected, true);
  });

  it('keeps connection status scoped to the signed-in user', async (t) => {
    const f = studio(t);
    await f.connect();
    assert.equal((await f.tool('compose_status', {}, 'bob')).connected, false);
  });

  it('does not persist credentials after a provider redirect', async (t) => {
    const f = studio(t);
    f.fetch.mock.mockImplementation(
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: 'https://untrusted.example/steal' },
        }),
    );
    await f.request('/api/connect', { body: { key: testKey } });
    assert.equal(f.bucket.map.has('users/alice/credential'), false);
  });
});

describe('HTTP guard response compatibility', () => {
  it('keeps the MCP method rejection body', async (t) => {
    const response = await studio(t).request('/mcp', { method: 'GET' });
    assert.equal(await response.text(), 'Method not allowed');
  });

  it('keeps the MCP method rejection status', async (t) => {
    assert.equal((await studio(t).request('/mcp', { method: 'GET' })).status, 405);
  });

  it('keeps the download method rejection body empty', async (t) => {
    assert.equal(await (await studio(t).request('/download/draft/job')).text(), '');
  });

  it('rejects malformed download paths before accessing storage', async (t) => {
    const response = await studio(t).request('/download/draft', { method: 'GET' });
    assert.equal(response.status, 404);
  });
});

describe('Private page response security', () => {
  it('opens the generations gallery at the Studio root', async (t) => {
    const response = await studio(t).request('/', { method: 'GET' });
    assert.match(await response.text(), /id="grid"/);
  });

  it('requires authentication at the Studio root', async (t) => {
    const response = await studio(t).request('/', { method: 'GET', user: null });
    assert.equal(response.status, 400);
  });

  it('authorizes exactly the script nonce rendered into the gallery', async (t) => {
    const response = await studio(t).request('/generations', { method: 'GET' });
    const html = await response.text();
    const nonce = html.match(/<script nonce="([^"]+)"/)[1];
    assert.ok(
      response.headers
        .get('content-security-policy')
        .includes(`script-src 'nonce-${nonce}'`),
    );
  });
});
