import { describe, expect, it } from 'vite-plus/test';

import { studio, testKey } from './helpers/studio.ts';

describe('HTTP authentication', () => {
  it('rejects a tool request without a signed-in user', async () => {
    const fixture = studio();
    expect((await fixture.api('compose_create', {}, null as unknown as string)).status).toBe(401);
  });

  it('rejects cross-origin credential changes', async () => {
    const fixture = studio();
    const response = await fixture.request('/api/connect', {
      body: { key: testKey },
      requestOrigin: 'https://evil.example',
    });
    expect(response.status).toBe(403);
  });

  it('rejects access to another user’s draft', async () => {
    const fixture = studio();
    const draft = await fixture.tool('compose_create');
    expect((await fixture.api('compose_read', { draft_id: draft.id }, 'bob')).status).toBe(404);
  });
});

describe('BFL credentials', () => {
  it('stores the key encrypted', async () => {
    const fixture = studio();
    await fixture.connect();
    const stored = new TextDecoder().decode(fixture.bucket.objects.get('users/alice/credential')?.data);
    expect(stored).not.toContain(testKey);
  });

  it('reports a successfully saved connection', async () => {
    const fixture = studio();
    await fixture.connect();
    expect((await fixture.tool('compose_status')).connected).toBe(true);
  });

  it('keeps connection status scoped to the signed-in user', async () => {
    const fixture = studio();
    await fixture.connect();
    expect((await fixture.tool('compose_status', {}, 'bob')).connected).toBe(false);
  });

  it('does not persist credentials after a provider redirect', async () => {
    const fixture = studio();
    fixture.fetch.mockImplementation(async () => {
      return await Promise.resolve(
        new Response(null, {
          headers: { location: 'https://untrusted.example/steal' },
          status: 302,
        }),
      );
    });
    await fixture.request('/api/connect', { body: { key: testKey } });
    expect(fixture.bucket.objects.has('users/alice/credential')).toBe(false);
  });
});

describe('HTTP guard response compatibility', () => {
  it('keeps the MCP method rejection body', async () => {
    const response = await studio().request('/mcp', { method: 'GET' });
    await expect(response.text()).resolves.toBe('Method not allowed');
  });

  it('keeps the MCP method rejection status', async () => {
    expect((await studio().request('/mcp', { method: 'GET' })).status).toBe(405);
  });

  it('keeps the download method rejection body empty', async () => {
    await expect((await studio().request('/download/draft/job')).text()).resolves.toBe('');
  });

  it('rejects malformed download paths before accessing storage', async () => {
    const response = await studio().request('/download/draft', { method: 'GET' });
    expect(response.status).toBe(404);
  });
});

describe('Private page response security', () => {
  it('opens the generations gallery at the Studio root', async () => {
    const response = await studio().request('/', { method: 'GET' });
    await expect(response.text()).resolves.toMatch(/id="grid"/u);
  });

  it('requires authentication at the Studio root', async () => {
    const response = await studio().request('/', { method: 'GET', user: null });
    expect(response.status).toBe(401);
  });

  it('authorizes exactly the script nonce rendered into the gallery', async () => {
    const response = await studio().request('/generations', { method: 'GET' });
    const html = await response.text();
    const nonce = /<script nonce="([^"]+)"/u.exec(html)?.[1];
    expect(nonce).toBeDefined();
    expect(response.headers.get('content-security-policy')).toContain(`script-src 'nonce-${nonce}'`);
  });
});
