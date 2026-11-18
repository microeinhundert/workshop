import { describe, expect, it } from 'vite-plus/test';

import { studio } from './helpers/studio.ts';

interface Ref {
  draft_id: string;
  request_id: string;
}

const deletion = (ref: Ref) => {
  return `/actions/generations/${ref.draft_id}/${ref.request_id}/delete`;
};

const form = (fields: Record<string, string> = {}) => {
  return new URLSearchParams(fields);
};

const isSameSite = (location: null | string) => {
  if (location === null || location === '') {
    return true;
  }
  return new URL(location, 'https://test.example').origin === 'https://test.example';
};

const nonceOf = (policy: string, directive: string) => {
  return new RegExp(`${directive}[^;]*'nonce-([^']+)'`, 'u').exec(policy)?.[1];
};

describe('Remix page and action boundaries', () => {
  it('server-renders saved generations before browser hydration', async () => {
    const fixture = studio();
    await fixture.completed();
    const page = await fixture.request('/generations', { method: 'GET' });
    await expect(page.text()).resolves.toMatch(/Person composition/u);
  });

  it('serves a standards-mode HTML document', async () => {
    const response = await studio().request('/generations', { method: 'GET' });
    await expect(response.text()).resolves.toMatch(/^<!doctype html>/iu);
  });

  it('shares its CSP nonce between scripts and styles for frame navigation', async () => {
    const fixture = studio();
    const page = await fixture.request('/generations', { method: 'GET' });
    const policy = String(page.headers.get('content-security-policy'));
    const script = nonceOf(policy, 'script-src');
    const style = nonceOf(policy, 'style-src');
    expect(script).toBeTypeOf('string');
    expect(style).toBe(script);
  });

  it('rejects a cross-origin deletion form', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const response = await fixture.request(deletion(ref), {
      body: form(),
      requestOrigin: 'https://untrusted.example',
    });
    expect(response.status).toBe(403);
  });

  it('preserves a generation after a cross-origin deletion attempt', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.request(deletion(ref), {
      body: form(),
      requestOrigin: 'https://untrusted.example',
    });
    expect((await fixture.tool('compose_result', ref)).result.available).toBe(true);
  });

  it('requires authentication for a deletion form', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const response = await fixture.request(deletion(ref), { body: form(), user: null });
    expect(response.status).not.toBe(200);
  });

  it('does not delete another owner’s generation through a form', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.request(deletion(ref), { body: form(), user: 'bob' });
    expect((await fixture.tool('compose_result', ref)).result.available).toBe(true);
  });

  it('never mutates a generation through GET', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.request(deletion(ref), { method: 'GET' });
    expect((await fixture.tool('compose_result', ref)).result.available).toBe(true);
  });

  it('deletes the selected generation through its native form action', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.request(deletion(ref), { body: form({ returnTo: '/generations' }) });
    expect((await fixture.api('compose_result', ref)).status).toBe(404);
  });

  it('preserves the draft when a native form deletes a generation', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.completed();
    await fixture.request(deletion(ref), { body: form({ returnTo: '/generations' }) });
    expect((await fixture.tool('compose_read', { draft_id: draft.id })).id).toBe(draft.id);
  });

  it('returns to the parent group after deleting one of its images', async () => {
    const fixture = studio();
    const { ref } = await fixture.prepared();
    const group = await fixture.tool('compose_generate_bulk', { ...ref, count: 2 });
    const returnTo = `/batches/${ref.draft_id}/${ref.request_id}`;
    const response = await fixture.request(deletion(group.items[0]), {
      body: form({ returnTo }),
    });
    expect(response.headers.get('location')).toBe(returnTo);
  });

  it('does not allow a deletion return URL to redirect to another site', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const response = await fixture.request(deletion(ref), {
      body: form({ returnTo: 'https://untrusted.example/' }),
    });
    const location = response.headers.get('location');
    expect(isSameSite(location)).toBe(true);
  });

  it('does not submit queued paid work from the group polling action', async () => {
    const fixture = studio();
    const { ref } = await fixture.prepared();
    await fixture.tool('compose_generate_bulk', { ...ref, count: 4 });
    fixture.fetch.mockClear();
    await fixture.request(`/batches/${ref.draft_id}/${ref.request_id}`, {
      body: form({ poll_cursor: '0' }),
    });
    expect(fixture.requests('/flux-3-image')).toHaveLength(0);
  });
});
