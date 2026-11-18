import { run } from './helpers/effects.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { postJSON, callTool, StudioRequestError } from '../worker/ui/api.ts';

describe('Studio browser API client', () => {
  it('returns the decoded server response', async (t) => {
    t.mock.method(globalThis, 'fetch', async () => Response.json({ connected: true }));
    assert.deepEqual(await run(postJSON('/api/connect', {})), { connected: true });
  });

  it('preserves actionable server error messages', async (t) => {
    t.mock.method(globalThis, 'fetch', async () =>
      Response.json({ error: 'Selected generation was deleted' }, { status: 400 }),
    );
    await assert.rejects(run(callTool('compose_result')), {
      name: 'StudioRequestError',
      message: 'Selected generation was deleted',
    });
  });

  it('wraps unreachable-server failures in a custom request error', async (t) => {
    t.mock.method(globalThis, 'fetch', async () => {
      throw new TypeError('Network failure');
    });
    await assert.rejects(run(postJSON('/api/tool', {})), StudioRequestError);
  });

  it('does not expose an unreadable HTML response as the error message', async (t) => {
    t.mock.method(
      globalThis,
      'fetch',
      async () => new Response('<html>private diagnostic</html>', { status: 502 }),
    );
    await assert.rejects(run(postJSON('/api/tool', {})), {
      message: 'Studio returned an unreadable response. Please try again.',
    });
  });

  it('encodes the selected generation in the tool request', async (t) => {
    const fetch = t.mock.method(globalThis, 'fetch', async () =>
      Response.json({ deleted: true }),
    );
    await run(
      callTool('compose_delete_generation', {
        draft_id: 'draft',
        request_id: 'job',
      }),
    );
    assert.deepEqual(JSON.parse(fetch.mock.calls[0].arguments[1].body), {
      name: 'compose_delete_generation',
      arguments: { draft_id: 'draft', request_id: 'job' },
    });
  });
});
