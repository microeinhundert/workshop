import { describe, expect, it } from 'vite-plus/test';

import { resultKey } from './helpers/addresses.ts';
import { isStored } from './helpers/bucket.ts';
import { studio } from './helpers/studio.ts';

describe('Generation submission', () => {
  it('claims concurrent requests with the same ID only once', async () => {
    const fixture = studio();
    const { ref } = await fixture.prepared();
    await Promise.all([fixture.tool('compose_generate', ref), fixture.tool('compose_generate', ref)]);
    expect(fixture.submissions()).toHaveLength(1);
  });

  it('does not resubmit a stored request', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    await fixture.tool('compose_generate', ref);
    expect(fixture.submissions()).toHaveLength(1);
  });

  it('returns the provider’s pending status when polling', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    expect((await fixture.tool('compose_poll', ref)).status).toBe('Pending');
  });

  it('does not submit a new job while polling', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    await fixture.tool('compose_poll', ref);
    expect(fixture.submissions()).toHaveLength(1);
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
    await fixture.bucket.delete(resultKey(ref));
    await fixture.tool('compose_poll', ref);
    expect(isStored(fixture.bucket, resultKey(ref))).toBe(true);
  });

  it('does not resubmit while repairing a missing result', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.bucket.delete(resultKey(ref));
    await fixture.tool('compose_poll', ref);
    expect(fixture.submissions()).toHaveLength(1);
  });
});
