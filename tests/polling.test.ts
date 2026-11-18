import { describe, expect, it, vi } from 'vite-plus/test';

import { studio } from './helpers/studio.ts';

const polling = () => {
  let elapsed = 0;
  const clock = {
    now: () => {
      return elapsed;
    },
    sleep: vi.fn<(ms: number) => Promise<void>>(async (ms) => {
      elapsed += ms;
      await Promise.resolve();
    }),
  };
  return { clock, fixture: studio({ pollingClock: clock }) };
};

const urlOf = (input: RequestInfo | URL) => {
  if (input instanceof Request) {
    return input.url;
  }
  return input.toString();
};

/** Answers status checks with the next queued provider state and serves the result image otherwise. */
const progressingProvider = (url: string, states: string[], result: Uint8Array<ArrayBuffer>) => {
  if (url.includes('get_result')) {
    return Response.json({
      result: { sample: 'https://delivery.bfl.ai/test.png' },
      status: states.shift(),
    });
  }
  return new Response(result, { headers: { 'content-type': 'image/png' } });
};

describe('Automatic generation polling', () => {
  it('waits for completion within one bounded call', async () => {
    const { clock, fixture } = polling();
    const { ref } = await fixture.submitted();
    clock.sleep.mockImplementation(async () => {
      fixture.state.ready = true;
      await Promise.resolve();
    });
    const result = await fixture.tool('compose_poll', { ...ref, wait_seconds: 20 });
    expect(result.status).toBe('Ready');
  });

  it('continues through reasoning and generating states', async () => {
    const { fixture } = polling();
    const { ref } = await fixture.submitted();
    const states = ['Reasoning', 'Generating', 'Ready'];
    fixture.fetch.mockImplementation(async (url) => {
      return await Promise.resolve(progressingProvider(urlOf(url), states, fixture.state.result));
    });
    expect((await fixture.tool('compose_poll', { ...ref, wait_seconds: 20 })).status).toBe('Ready');
  });

  it('returns a continuation hint when the wait budget expires', async () => {
    const { fixture } = polling();
    const { ref } = await fixture.submitted();
    expect((await fixture.tool('compose_poll', { ...ref, wait_seconds: 5 })).polling.continue_polling).toBe(true);
  });

  it('bounds the total sleep to the requested wait window', async () => {
    const { clock, fixture } = polling();
    const { ref } = await fixture.submitted();
    await fixture.tool('compose_poll', { ...ref, wait_seconds: 5 });
    expect(clock.now()).toBe(5000);
  });

  it('spaces backend status checks by two seconds', async () => {
    const { clock, fixture } = polling();
    const { ref } = await fixture.submitted();
    await fixture.tool('compose_poll', { ...ref, wait_seconds: 5 });
    expect(
      clock.sleep.mock.calls.map((call) => {
        return call[0];
      }),
    ).toStrictEqual([2000, 2000, 1000]);
  });

  it('continues the same saved request across wait windows', async () => {
    const { fixture } = polling();
    const { ref } = await fixture.submitted();
    await fixture.tool('compose_poll', { ...ref, wait_seconds: 2 });
    fixture.state.ready = true;
    const result = await fixture.tool('compose_poll', { ...ref, wait_seconds: 20 });
    expect(result.id).toBe(ref.request_id);
  });

  it('returns the detail-page URL once finished', async () => {
    const { fixture } = polling();
    const { ref } = await fixture.submitted();
    fixture.state.ready = true;
    expect((await fixture.tool('compose_poll', { ...ref, wait_seconds: 20 })).result.view_url.endsWith(`/${ref.draft_id}/${ref.request_id}`)).toBe(true);
  });

  it.each(['Error', 'Failed', 'Request Moderated', 'Content Moderated', 'Task not found'])('stops immediately on %s', async (status) => {
    const { clock, fixture } = polling();
    const { ref } = await fixture.submitted();
    fixture.fetch.mockImplementation(async () => {
      return await Promise.resolve(Response.json({ status }));
    });
    await fixture.tool('compose_poll', { ...ref, wait_seconds: 20 });
    expect(clock.sleep).not.toHaveBeenCalled();
  });

  it('preserves the provider failure message', async () => {
    const { fixture } = polling();
    const { ref } = await fixture.submitted();
    fixture.fetch.mockImplementation(async () => {
      return await Promise.resolve(Response.json({ details: { error: 'Provider task failed' }, status: 'Error' }));
    });
    expect((await fixture.tool('compose_poll', { ...ref, wait_seconds: 20 })).error).toBe('Provider task failed');
  });

  it('does not repeat paid generation while waiting', async () => {
    const { fixture } = polling();
    const { ref } = await fixture.submitted();
    fixture.fetch.mockClear();
    await fixture.tool('compose_poll', { ...ref, wait_seconds: 5 });
    expect(fixture.requests('/flux-3-image')).toHaveLength(0);
  });

  it('does not return prompt/input data on pending checks', async () => {
    const { fixture } = polling();
    const { ref } = await fixture.submitted();
    expect((await fixture.tool('compose_poll', ref)).input).toBeUndefined();
  });

  it('returns cached completion without waiting', async () => {
    const { clock, fixture } = polling();
    const { ref } = await fixture.completed();
    await fixture.tool('compose_poll', { ...ref, wait_seconds: 20 });
    expect(clock.sleep).not.toHaveBeenCalled();
  });

  it.each([-1, 21, 0.5, '20'])('rejects invalid wait_seconds %j', async (seconds) => {
    const { fixture } = polling();
    const { ref } = await fixture.submitted();
    expect((await fixture.api('compose_poll', { ...ref, wait_seconds: seconds })).status).toBe(400);
  });

  it('supports existing single-check calls without wait_seconds', async () => {
    const { clock, fixture } = polling();
    const { ref } = await fixture.submitted();
    await fixture.tool('compose_poll', ref);
    expect(clock.sleep).not.toHaveBeenCalled();
  });

  it('does not wait when the polling URL is missing', async () => {
    const { clock, fixture } = polling();
    const { ref } = await fixture.submitted();
    const key = `users/alice/jobs/${ref.draft_id}/${ref.request_id}`;
    const record = (await (await fixture.bucket.get(key))?.json()) as Record<string, unknown>;
    delete record.polling_url;
    await fixture.bucket.put(key, JSON.stringify(record));
    expect((await fixture.tool('compose_poll', { ...ref, wait_seconds: 20 })).polling.continue_polling).toBe(false);
    expect(clock.sleep).not.toHaveBeenCalled();
  });

  it('stops if the user deletes the job while waiting', async () => {
    const { clock, fixture } = polling();
    const { ref } = await fixture.submitted();
    clock.sleep.mockImplementation(async () => {
      await fixture.tool('compose_delete_generation', ref);
    });
    expect((await fixture.call('compose_poll', { ...ref, wait_seconds: 20 })).isError).toBe(true);
  });
});
