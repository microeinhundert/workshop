import { Effect, MutableList, MutableRef, Struct } from 'effect';
import { describe, expect, it, vi } from 'vite-plus/test';

import { jobKey, type WireRef } from './helpers/addresses.ts';
import { reviseJson } from './helpers/bucket.ts';
import { imageResponse, isStatusCheck, readyStatus, respondWith } from './helpers/provider.ts';
import { type Studio, studio } from './helpers/studio.ts';

/**
 * Applies a state change asynchronously, as a real sleep resumes on a later tick.
 */
const settle = async (change: () => void) => {
  await Effect.runPromise(Effect.sync(change));
};

/**
 * Studio fixture on a test-owned clock whose sleeps advance time instantly.
 */
const polling = () => {
  const elapsed = MutableRef.make(0);

  const clock = {
    now: () => {
      return MutableRef.get(elapsed);
    },
    sleep: vi.fn<(ms: number) => Promise<void>>(async (ms) => {
      await settle(() => {
        MutableRef.update(elapsed, (time) => {
          return time + ms;
        });
      });
    }),
  };

  return { clock, fixture: studio({ pollingClock: clock }) };
};

/**
 * Provider that walks status checks through the given states and serves the result image otherwise.
 */
const progressingProvider = (fixture: Studio, states: readonly string[]) => {
  const remaining = MutableList.make<string>();
  MutableList.appendAll(remaining, states);

  return respondWith((url) => {
    if (!isStatusCheck(url)) {
      return imageResponse(fixture.state.result);
    }

    const state = MutableList.take(remaining);

    if (state === MutableList.Empty) {
      return readyStatus();
    }

    return readyStatus(state);
  });
};

/**
 * Polls a generation, waiting up to the given number of seconds for it to finish.
 */
const waitFor = async (fixture: Studio, ref: WireRef, seconds: number) => {
  return await fixture.tool('compose_poll', { ...ref, wait_seconds: seconds });
};

describe('Automatic generation polling', () => {
  it('waits for completion within one bounded call', async () => {
    const { clock, fixture } = polling();
    const { ref } = await fixture.submitted();
    clock.sleep.mockImplementation(async () => {
      await settle(() => {
        MutableRef.set(fixture.state.ready, true);
      });
    });
    expect((await waitFor(fixture, ref, 20)).status).toBe('Ready');
  });

  it('continues through reasoning and generating states', async () => {
    const { fixture } = polling();
    const { ref } = await fixture.submitted();
    fixture.fetch.mockImplementation(progressingProvider(fixture, ['Reasoning', 'Generating', 'Ready']));
    expect((await waitFor(fixture, ref, 20)).status).toBe('Ready');
  });

  it('returns a continuation hint when the wait budget expires', async () => {
    const { fixture } = polling();
    const { ref } = await fixture.submitted();
    expect((await waitFor(fixture, ref, 5)).polling.continue_polling).toBe(true);
  });

  it('bounds the total sleep to the requested wait window', async () => {
    const { clock, fixture } = polling();
    const { ref } = await fixture.submitted();
    await waitFor(fixture, ref, 5);
    expect(clock.now()).toBe(5000);
  });

  it('spaces backend status checks by two seconds', async () => {
    const { clock, fixture } = polling();
    const { ref } = await fixture.submitted();
    await waitFor(fixture, ref, 5);
    expect(clock.sleep.mock.calls).toStrictEqual([[2000], [2000], [1000]]);
  });

  it('continues the same saved request across wait windows', async () => {
    const { fixture } = polling();
    const { ref } = await fixture.submitted();
    await waitFor(fixture, ref, 2);
    MutableRef.set(fixture.state.ready, true);
    expect((await waitFor(fixture, ref, 20)).id).toBe(ref.request_id);
  });

  it('returns the detail-page URL once finished', async () => {
    const { fixture } = polling();
    const { ref } = await fixture.submitted();
    MutableRef.set(fixture.state.ready, true);
    expect((await waitFor(fixture, ref, 20)).result.view_url).toMatch(new RegExp(`/${ref.draft_id}/${ref.request_id}$`, 'u'));
  });

  it.each(['Error', 'Failed', 'Request Moderated', 'Content Moderated', 'Task not found'])('stops immediately on %s', async (status) => {
    const { clock, fixture } = polling();
    const { ref } = await fixture.submitted();
    fixture.fetch.mockImplementation(
      respondWith(() => {
        return Response.json({ status });
      }),
    );
    await waitFor(fixture, ref, 20);
    expect(clock.sleep).not.toHaveBeenCalled();
  });

  it('preserves the provider failure message', async () => {
    const { fixture } = polling();
    const { ref } = await fixture.submitted();
    fixture.fetch.mockImplementation(
      respondWith(() => {
        return Response.json({ details: { error: 'Provider task failed' }, status: 'Error' });
      }),
    );
    expect((await waitFor(fixture, ref, 20)).error).toBe('Provider task failed');
  });

  it('does not repeat paid generation while waiting', async () => {
    const { fixture } = polling();
    const { ref } = await fixture.submitted();
    await waitFor(fixture, ref, 5);
    expect(fixture.submissions()).toHaveLength(1);
  });

  it('does not return prompt/input data on pending checks', async () => {
    const { fixture } = polling();
    const { ref } = await fixture.submitted();
    expect((await fixture.tool('compose_poll', ref)).input).toBeUndefined();
  });

  it('returns cached completion without waiting', async () => {
    const { clock, fixture } = polling();
    const { ref } = await fixture.completed();
    await waitFor(fixture, ref, 20);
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
    await reviseJson(fixture.bucket, jobKey(ref), (record) => {
      return Struct.omit(record, ['polling_url']);
    });
    expect((await waitFor(fixture, ref, 20)).polling.continue_polling).toBe(false);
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
