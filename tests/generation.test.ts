import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vite-plus/test';

import { resultKey, type WireRef } from './helpers/addresses.ts';
import { isStored } from './helpers/bucket.ts';
import { type Studio, studio } from './helpers/studio.ts';

/**
 * Requests a generation through the JSON tool API as an Effect.
 */
const requestGeneration = (fixture: Studio, ref: WireRef) => {
  return Effect.promise(async () => {
    return await fixture.tool('compose_generate', ref);
  });
};

describe('Generation submission', () => {
  it.effect('claims concurrent requests with the same ID only once', () => {
    const fixture = studio();

    return Effect.gen(function* () {
      const { ref } = yield* Effect.promise(fixture.prepared);
      yield* Effect.all([requestGeneration(fixture, ref), requestGeneration(fixture, ref)], { concurrency: 'unbounded' });
      expect(fixture.submissions()).toHaveLength(1);
    });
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
