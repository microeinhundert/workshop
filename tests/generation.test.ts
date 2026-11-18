import { describe, expect, it } from 'vite-plus/test';

import { studio } from './helpers/studio.ts';

describe('Generation submission', () => {
  it('claims concurrent requests with the same ID only once', async () => {
    const fixture = studio();
    const { ref } = await fixture.prepared();
    await Promise.all([fixture.tool('compose_generate', ref), fixture.tool('compose_generate', ref)]);
    expect(fixture.requests('/flux-3-image')).toHaveLength(1);
  });

  it('does not resubmit a stored request', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    await fixture.tool('compose_generate', ref);
    expect(fixture.requests('/flux-3-image')).toHaveLength(1);
  });

  it('returns the provider’s pending status when polling', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    expect((await fixture.tool('compose_poll', ref)).status).toBe('Pending');
  });

  it('does not submit a new job while polling', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    fixture.fetch.mockClear();
    await fixture.tool('compose_poll', ref);
    expect(fixture.requests('/flux-3-image')).toHaveLength(0);
  });

  it('reuses the descriptor of an already cached result', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const first = await fixture.tool('compose_poll', ref);
    const second = await fixture.tool('compose_poll', ref);
    expect(second.result).toStrictEqual(first.result);
  });

  it('recovers a ready generation whose stored result is missing', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const resultKey = `users/alice/results/${ref.draft_id}/${ref.request_id}`;
    fixture.bucket.objects.delete(resultKey);
    await fixture.tool('compose_poll', ref);
    expect(fixture.bucket.objects.has(resultKey)).toBe(true);
  });

  it('does not resubmit while repairing a missing result', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    fixture.bucket.objects.delete(`users/alice/results/${ref.draft_id}/${ref.request_id}`);
    fixture.fetch.mockClear();
    await fixture.tool('compose_poll', ref);
    expect(fixture.requests('/flux-3-image')).toHaveLength(0);
  });
});
