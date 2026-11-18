import { assertTrue } from '@effect/vitest/utils';
import { Option, String } from 'effect';
import { describe, expect, it } from 'vite-plus/test';

import { isStored, storedText } from './helpers/bucket.ts';
import { respondWith, untrustedRedirect } from './helpers/provider.ts';
import { studio } from './helpers/studio.ts';
import { TEST_KEY } from './helpers/tool-calls.ts';

/**
 * Storage key of the signed-in user's encrypted BFL key.
 */
const CREDENTIAL_KEY = 'users/alice/credential';

/**
 * Nonce of the first script a page renders.
 */
const scriptNonce = (html: string) => {
  return String.match(/<script nonce="([^"]+)"/u)(html).pipe(
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
  );
};

describe('HTTP authentication', () => {
  it('rejects a tool request without a signed-in user', async () => {
    expect((await studio().api('compose_create', {}, null)).status).toBe(401);
  });

  it('rejects cross-origin credential changes', async () => {
    const response = await studio().request('/api/connect', { body: { key: TEST_KEY }, requestOrigin: 'https://evil.example' });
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
    expect(storedText(fixture.bucket, CREDENTIAL_KEY)).not.toContain(TEST_KEY);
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
    fixture.fetch.mockImplementation(respondWith(untrustedRedirect));
    await fixture.request('/api/connect', { body: { key: TEST_KEY } });
    expect(isStored(fixture.bucket, CREDENTIAL_KEY)).toBe(false);
  });
});

describe('HTTP guard response compatibility', () => {
  it('keeps the MCP method rejection body', async () => {
    await expect((await studio().get('/mcp')).text()).resolves.toBe('Method not allowed');
  });

  it('keeps the MCP method rejection status', async () => {
    expect((await studio().get('/mcp')).status).toBe(405);
  });

  it('answers a download method rejection with its plain-text message', async () => {
    await expect((await studio().request('/download/draft/job')).text()).resolves.toBe('Method not allowed');
  });

  it('rejects malformed download paths before accessing storage', async () => {
    expect((await studio().get('/download/draft')).status).toBe(404);
  });
});

describe('Private page response security', () => {
  it('opens the generations gallery at the Studio root', async () => {
    await expect((await studio().get('/')).text()).resolves.toMatch(/id="grid"/u);
  });

  it('requires authentication at the Studio root', async () => {
    expect((await studio().get('/', { user: null })).status).toBe(401);
  });

  it('authorizes exactly the script nonce rendered into the gallery', async () => {
    const response = await studio().get('/generations');
    const nonce = scriptNonce(await response.text());
    assertTrue(Option.isSome(nonce));
    expect(response.headers.get('content-security-policy')).toContain(`script-src 'nonce-${nonce.value}'`);
  });
});
