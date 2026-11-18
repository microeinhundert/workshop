import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { refreshFrame, ViewRequestError } from '../worker/ui/effects.ts';
import { run } from './helpers/effects.mjs';
import { studio } from './helpers/studio.mjs';

describe('Remix browser request boundary', () => {
  it('returns the current frame transition signal', async () => {
    const signal = new AbortController().signal;
    assert.equal(
      await run(refreshFrame({ reload: () => Promise.resolve(signal) })),
      signal,
    );
  });
  it('preserves actionable connection errors in the server-rendered form', async (t) => {
    const f = studio(t);
    const response = await f.request('/actions/connection', {
      body: new URLSearchParams({ key: 'short' }),
    });
    assert.match(await response.text(), /id="status"[^>]*[\s\S]*API key/);
  });
  it('wraps unreachable frame failures in a custom request error', async () => {
    await assert.rejects(
      run(
        refreshFrame({
          reload: () => Promise.reject(new TypeError('Network failure')),
        }),
      ),
      ViewRequestError,
    );
  });
  it('does not expose private response diagnostics in the user-facing message', async () => {
    await assert.rejects(
      run(
        refreshFrame({
          reload: () => Promise.reject(new Error('<html>private diagnostic</html>')),
        }),
      ),
      { message: 'Could not update Studio. Check your connection and try again.' },
    );
  });
  it('forwards the selected native form and method to the Remix frame', async (t) => {
    const reload = t.mock.fn(() => Promise.resolve(new AbortController().signal));
    const body = new FormData();
    body.set('returnTo', '/generations');
    await run(
      refreshFrame(
        { reload },
        { src: '/actions/generations/draft/job/delete', method: 'POST', body },
      ),
    );
    assert.deepEqual(reload.mock.calls[0].arguments[0], {
      src: '/actions/generations/draft/job/delete',
      method: 'POST',
      body,
    });
  });
});
