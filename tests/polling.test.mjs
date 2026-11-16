import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio } from './helpers/studio.mjs';

function polling(t) {
  let elapsed = 0;
  const clock = {
    now: () => elapsed,
    sleep: t.mock.fn(async (ms) => {
      elapsed += ms;
    }),
  };
  return { f: studio(t, { pollingClock: clock }), clock };
}

describe('Automatic generation polling', () => {
  it('waits for completion within one bounded call', async (t) => {
    const { f, clock } = polling(t);
    const { ref } = await f.submitted();
    clock.sleep.mock.mockImplementation(async (ms) => {
      f.state.ready = true;
    });
    const result = await f.tool('compose_poll', { ...ref, wait_seconds: 20 });
    assert.equal(result.status, 'Ready');
  });

  it('continues through reasoning and generating states', async (t) => {
    const { f } = polling(t);
    const { ref } = await f.submitted();
    const states = ['Reasoning', 'Generating', 'Ready'];
    f.fetch.mock.mockImplementation(async (url) =>
      String(url).includes('get_result')
        ? Response.json({
            status: states.shift(),
            result: { sample: 'https://delivery.bfl.ai/test.png' },
          })
        : new Response(f.state.result, { headers: { 'content-type': 'image/png' } }),
    );
    assert.equal(
      (await f.tool('compose_poll', { ...ref, wait_seconds: 20 })).status,
      'Ready',
    );
  });

  it('returns a continuation hint when the wait budget expires', async (t) => {
    const { f } = polling(t);
    const { ref } = await f.submitted();
    assert.equal(
      (await f.tool('compose_poll', { ...ref, wait_seconds: 5 })).polling
        .continue_polling,
      true,
    );
  });

  it('bounds the total sleep to the requested wait window', async (t) => {
    const { f, clock } = polling(t);
    const { ref } = await f.submitted();
    await f.tool('compose_poll', { ...ref, wait_seconds: 5 });
    assert.equal(clock.now(), 5000);
  });

  it('spaces backend status checks by two seconds', async (t) => {
    const { f, clock } = polling(t);
    const { ref } = await f.submitted();
    await f.tool('compose_poll', { ...ref, wait_seconds: 5 });
    assert.deepEqual(
      clock.sleep.mock.calls.map((call) => call.arguments[0]),
      [2000, 2000, 1000],
    );
  });

  it('continues the same saved request across wait windows', async (t) => {
    const { f } = polling(t);
    const { ref } = await f.submitted();
    await f.tool('compose_poll', { ...ref, wait_seconds: 2 });
    f.state.ready = true;
    const result = await f.tool('compose_poll', { ...ref, wait_seconds: 20 });
    assert.equal(result.id, ref.request_id);
  });

  it('returns the detail-page URL once finished', async (t) => {
    const { f } = polling(t);
    const { ref } = await f.submitted();
    f.state.ready = true;
    assert.ok(
      (
        await f.tool('compose_poll', { ...ref, wait_seconds: 20 })
      ).result.view_url.endsWith(`/${ref.draft_id}/${ref.request_id}`),
    );
  });

  for (const status of [
    'Error',
    'Failed',
    'Request Moderated',
    'Content Moderated',
    'Task not found',
  ]) {
    it(`stops immediately on ${status}`, async (t) => {
      const { f, clock } = polling(t);
      const { ref } = await f.submitted();
      f.fetch.mock.mockImplementation(async () => Response.json({ status }));
      await f.tool('compose_poll', { ...ref, wait_seconds: 20 });
      assert.equal(clock.sleep.mock.callCount(), 0);
    });
  }

  it('preserves the provider failure message', async (t) => {
    const { f } = polling(t);
    const { ref } = await f.submitted();
    f.fetch.mock.mockImplementation(async () =>
      Response.json({ status: 'Error', details: { error: 'Provider task failed' } }),
    );
    assert.equal(
      (await f.tool('compose_poll', { ...ref, wait_seconds: 20 })).error,
      'Provider task failed',
    );
  });

  it('does not repeat paid generation while waiting', async (t) => {
    const { f } = polling(t);
    const { ref } = await f.submitted();
    f.fetch.mock.resetCalls();
    await f.tool('compose_poll', { ...ref, wait_seconds: 5 });
    assert.equal(f.requests('/flux-3-image').length, 0);
  });

  it('does not return prompt/input data on pending checks', async (t) => {
    const { f } = polling(t);
    const { ref } = await f.submitted();
    assert.equal((await f.tool('compose_poll', ref)).input, undefined);
  });

  it('returns cached completion without waiting', async (t) => {
    const { f, clock } = polling(t);
    const { ref } = await f.completed();
    await f.tool('compose_poll', { ...ref, wait_seconds: 20 });
    assert.equal(clock.sleep.mock.callCount(), 0);
  });

  for (const seconds of [-1, 21, 0.5, '20']) {
    it(`rejects invalid wait_seconds ${JSON.stringify(seconds)}`, async (t) => {
      const { f } = polling(t);
      const { ref } = await f.submitted();
      assert.equal(
        (await f.api('compose_poll', { ...ref, wait_seconds: seconds })).status,
        400,
      );
    });
  }

  it('supports existing single-check calls without wait_seconds', async (t) => {
    const { f, clock } = polling(t);
    const { ref } = await f.submitted();
    await f.tool('compose_poll', ref);
    assert.equal(clock.sleep.mock.callCount(), 0);
  });

  it('does not wait when the polling URL is missing', async (t) => {
    const { f, clock } = polling(t);
    const { ref } = await f.submitted();
    const key = `users/alice/jobs/${ref.draft_id}/${ref.request_id}`;
    const record = await (await f.bucket.get(key)).json();
    delete record.polling_url;
    await f.bucket.put(key, JSON.stringify(record));
    assert.equal(
      (await f.tool('compose_poll', { ...ref, wait_seconds: 20 })).polling
        .continue_polling,
      false,
    );
    assert.equal(clock.sleep.mock.callCount(), 0);
  });

  it('stops if the user deletes the job while waiting', async (t) => {
    const { f, clock } = polling(t);
    const { ref } = await f.submitted();
    clock.sleep.mock.mockImplementation(async () => {
      await f.tool('compose_delete_generation', ref);
    });
    assert.equal(
      (await f.call('compose_poll', { ...ref, wait_seconds: 20 })).isError,
      true,
    );
  });
});
