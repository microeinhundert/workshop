import { describe, it } from '@effect/vitest';
import { assertInstanceOf, deepStrictEqual, strictEqual } from '@effect/vitest/utils';
import { Effect } from 'effect';
import { type FrameHandleEventMap, TypedEventTarget } from 'remix/component';
import { expect, vi } from 'vite-plus/test';

import { refreshFrame, ViewRequestError } from '@/shared/ui/effects';

import { studio } from './helpers/studio.ts';

/**
 * Remix frame handle the request boundary drives.
 */
type Frame = Parameters<typeof refreshFrame>[0];

/**
 * Reload operation of a Remix frame.
 */
type Reload = Frame['reload'];

/**
 * A real Remix frame event target whose only behavior is the given reload; direct content replacement is a no-op spy.
 */
const frame = (reload: Reload): Frame => {
  return Object.assign(new TypedEventTarget<FrameHandleEventMap>(), { reload, replace: vi.fn<Frame['replace']>(), src: '' });
};

describe('Remix browser request boundary', () => {
  it.effect('returns the current frame transition signal', () => {
    const { signal } = new AbortController();

    return Effect.gen(function* () {
      strictEqual(yield* refreshFrame(frame(vi.fn<Reload>().mockResolvedValue(signal))), signal);
    });
  });

  it('preserves actionable connection errors in the server-rendered form', async () => {
    const response = await studio().request('/actions/connection', { body: new URLSearchParams({ key: 'short' }) });
    await expect(response.text()).resolves.toMatch(/id="status"[^>]*[\s\S]*API key/u);
  });

  it.effect('wraps unreachable frame failures in a custom request error', () => {
    return Effect.gen(function* () {
      assertInstanceOf(yield* Effect.flip(refreshFrame(frame(vi.fn<Reload>().mockRejectedValue(new TypeError('Network failure'))))), ViewRequestError);
    });
  });

  it.effect('does not expose private response diagnostics in the user-facing message', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(refreshFrame(frame(vi.fn<Reload>().mockRejectedValue(new Error('<html>private diagnostic</html>')))));
      strictEqual(failure.message, 'Could not update Studio. Check your connection and try again.');
    });
  });

  it.effect('forwards the selected native form and method to the Remix frame', () => {
    const reload = vi.fn<Reload>().mockResolvedValue(new AbortController().signal);
    const body = new FormData();
    body.set('returnTo', '/generations');

    return Effect.gen(function* () {
      yield* refreshFrame(frame(reload), { body, method: 'POST', src: '/actions/generations/draft/job/delete' });
      deepStrictEqual(reload.mock.calls[0][0], { body, method: 'POST', src: '/actions/generations/draft/job/delete' });
    });
  });
});
