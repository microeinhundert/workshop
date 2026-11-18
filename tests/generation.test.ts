import { describe, expect, it } from 'vite-plus/test';

import { studio } from './helpers/studio.ts';

describe('Generation submission', () => {
  it('claims concurrent requests with the same ID only once', async () => {
    const f = studio();
    const { ref } = await f.prepared();
    await Promise.all([f.tool('compose_generate', ref), f.tool('compose_generate', ref)]);
    expect(f.requests('/flux-3-image')).toHaveLength(1);
  });

  it('does not resubmit a stored request', async () => {
    const f = studio();
    const { ref } = await f.submitted();
    await f.tool('compose_generate', ref);
    expect(f.requests('/flux-3-image')).toHaveLength(1);
  });

  it('returns the provider’s pending status when polling', async () => {
    const f = studio();
    const { ref } = await f.submitted();
    expect((await f.tool('compose_poll', ref)).status).toBe('Pending');
  });

  it('does not submit a new job while polling', async () => {
    const f = studio();
    const { ref } = await f.submitted();
    f.fetch.mockClear();
    await f.tool('compose_poll', ref);
    expect(f.requests('/flux-3-image')).toHaveLength(0);
  });

  it('reuses the descriptor of an already cached result', async () => {
    const f = studio();
    const { ref } = await f.completed();
    const first = await f.tool('compose_poll', ref);
    const second = await f.tool('compose_poll', ref);
    expect(second.result).toStrictEqual(first.result);
  });

  it('recovers a ready generation whose stored result is missing', async () => {
    const f = studio();
    const { ref } = await f.completed();
    const resultKey = `users/alice/results/${ref.draft_id}/${ref.request_id}`;
    f.bucket.objects.delete(resultKey);
    await f.tool('compose_poll', ref);
    expect(f.bucket.objects.has(resultKey)).toBe(true);
  });

  it('does not resubmit while repairing a missing result', async () => {
    const f = studio();
    const { ref } = await f.completed();
    f.bucket.objects.delete(`users/alice/results/${ref.draft_id}/${ref.request_id}`);
    f.fetch.mockClear();
    await f.tool('compose_poll', ref);
    expect(f.requests('/flux-3-image')).toHaveLength(0);
  });
});
