import { describe, expect, it, vi } from 'vite-plus/test';

import { refreshFrame, ViewRequestError } from '@/shared/ui/effects';

import { run } from './helpers/effects.ts';
import { studio } from './helpers/studio.ts';

type Frame = Parameters<typeof refreshFrame>[0];

type Reload = Frame['reload'];

/** A Remix frame handle whose only behavior is the given reload. */
const frame = (reload: Reload) => {
  return { reload } as Frame;
};

describe('Remix browser request boundary', () => {
  it('returns the current frame transition signal', async () => {
    const { signal } = new AbortController();
    await expect(
      run(
        refreshFrame(
          frame(async () => {
            return await Promise.resolve(signal);
          }),
        ),
      ),
    ).resolves.toBe(signal);
  });

  it('preserves actionable connection errors in the server-rendered form', async () => {
    const fixture = studio();
    const response = await fixture.request('/actions/connection', {
      body: new URLSearchParams({ key: 'short' }),
    });
    await expect(response.text()).resolves.toMatch(/id="status"[^>]*[\s\S]*API key/u);
  });

  it('wraps unreachable frame failures in a custom request error', async () => {
    await expect(
      run(
        refreshFrame(
          frame(async () => {
            return await Promise.reject(new TypeError('Network failure'));
          }),
        ),
      ),
    ).rejects.toBeInstanceOf(ViewRequestError);
  });

  it('does not expose private response diagnostics in the user-facing message', async () => {
    await expect(
      run(
        refreshFrame(
          frame(async () => {
            return await Promise.reject(new Error('<html>private diagnostic</html>'));
          }),
        ),
      ),
    ).rejects.toMatchObject({ message: 'Could not update Studio. Check your connection and try again.' });
  });

  it('forwards the selected native form and method to the Remix frame', async () => {
    const reload = vi.fn<Reload>(async () => {
      return await Promise.resolve(new AbortController().signal);
    });
    const body = new FormData();
    body.set('returnTo', '/generations');
    await run(refreshFrame(frame(reload), { body, method: 'POST', src: '/actions/generations/draft/job/delete' }));
    expect(reload.mock.calls[0][0]).toStrictEqual({
      body,
      method: 'POST',
      src: '/actions/generations/draft/job/delete',
    });
  });
});
