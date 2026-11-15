import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio } from './helpers/studio.mjs';

describe('Generation submission', () => {
  it('claims concurrent requests with the same ID only once', async (t) => {
    const f = studio(t);
    const { ref } = await f.prepared();
    await Promise.all([
      f.tool('compose_generate', ref),
      f.tool('compose_generate', ref),
    ]);
    assert.equal(f.requests('/flux-3-image').length, 1);
  });

  it('does not resubmit a stored request', async (t) => {
    const f = studio(t);
    const { ref } = await f.submitted();
    await f.tool('compose_generate', ref);
    assert.equal(f.requests('/flux-3-image').length, 1);
  });

  it('returns the provider’s pending status when polling', async (t) => {
    const f = studio(t);
    const { ref } = await f.submitted();
    assert.equal((await f.tool('compose_poll', ref)).status, 'Pending');
  });

  it('does not submit a new job while polling', async (t) => {
    const f = studio(t);
    const { ref } = await f.submitted();
    f.fetch.mock.resetCalls();
    await f.tool('compose_poll', ref);
    assert.equal(f.requests('/flux-3-image').length, 0);
  });

  it('reuses the descriptor of an already cached result', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const first = await f.tool('compose_poll', ref);
    const second = await f.tool('compose_poll', ref);
    assert.deepEqual(second.result, first.result);
  });

  it('recovers a ready generation whose stored result is missing', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    f.bucket.map.delete(`users/alice/results/${ref.draft_id}/${ref.request_id}`);
    await f.tool('compose_poll', ref);
    assert.ok(
      f.bucket.map.has(`users/alice/results/${ref.draft_id}/${ref.request_id}`),
    );
  });

  it('does not resubmit while repairing a missing result', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    f.bucket.map.delete(`users/alice/results/${ref.draft_id}/${ref.request_id}`);
    f.fetch.mock.resetCalls();
    await f.tool('compose_poll', ref);
    assert.equal(f.requests('/flux-3-image').length, 0);
  });
});
