import { describe, it } from '@effect/vitest';
import { Effect, MutableList, MutableRef, Struct } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { jobKey, type WireRef } from './helpers/addresses.ts';
import { reviseJson } from './helpers/bucket.ts';
import { imageResponse, isStatusCheck, readyStatus, respondWith } from './helpers/provider.ts';
import { type Studio, studio } from './helpers/studio.ts';

/**
 * Studio fixture on a test-owned clock whose sleeps advance time instantly.
 */
const polling = Effect.gen(function* () {
  const elapsed = MutableRef.make(0);

  const clock = {
    now: () => {
      return MutableRef.get(elapsed);
    },
    sleep: vi.fn<(ms: number) => Effect.Effect<void>>((ms) => {
      return Effect.sync(() => {
        MutableRef.update(elapsed, (time) => {
          return time + ms;
        });
      });
    }),
  };

  const fixture = yield* studio({ pollingClock: clock });

  return { clock, fixture };
});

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
const waitFor = (fixture: Studio, ref: WireRef, seconds: number) => {
  return fixture.tool('compose_poll', { ...ref, wait_seconds: seconds });
};

describe('Automatic generation polling', () => {
  it.effect('waits for completion within one bounded call', () => {
    return Effect.gen(function* () {
      const { clock, fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      clock.sleep.mockReturnValue(
        Effect.sync(() => {
          MutableRef.set(fixture.state.ready, true);
        }),
      );
      expect((yield* waitFor(fixture, ref, 20)).status).toBe('Ready');
    });
  });

  it.effect('continues through reasoning and generating states', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      fixture.fetch.mockImplementation(progressingProvider(fixture, ['Reasoning', 'Generating', 'Ready']));
      expect((yield* waitFor(fixture, ref, 20)).status).toBe('Ready');
    });
  });

  it.effect('returns a continuation hint when the wait budget expires', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      expect((yield* waitFor(fixture, ref, 5)).polling.continue_polling).toBe(true);
    });
  });

  it.effect('returns once no further check fits in the requested wait window', () => {
    return Effect.gen(function* () {
      const { clock, fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      yield* waitFor(fixture, ref, 5);
      expect(clock.now()).toBe(4000);
    });
  });

  it.effect('spaces backend status checks by two seconds', () => {
    return Effect.gen(function* () {
      const { clock, fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      yield* waitFor(fixture, ref, 5);
      expect(clock.sleep.mock.calls).toStrictEqual([[2000], [2000]]);
    });
  });

  it.effect('continues the same saved request across wait windows', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      yield* waitFor(fixture, ref, 2);
      MutableRef.set(fixture.state.ready, true);
      expect((yield* waitFor(fixture, ref, 20)).id).toBe(ref.request_id);
    });
  });

  it.effect('returns the detail-page URL once finished', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      MutableRef.set(fixture.state.ready, true);
      expect((yield* waitFor(fixture, ref, 20)).result.view_url).toMatch(new RegExp(`/${ref.draft_id}/${ref.request_id}$`, 'u'));
    });
  });

  it.effect.each(['Error', 'Failed', 'Request Moderated', 'Content Moderated', 'Task not found'])('stops immediately on %s', (status) => {
    return Effect.gen(function* () {
      const { clock, fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      fixture.fetch.mockImplementation(
        respondWith(() => {
          return Response.json({ status });
        }),
      );
      yield* waitFor(fixture, ref, 20);
      expect(clock.sleep).not.toHaveBeenCalled();
    });
  });

  it.effect('preserves the provider failure message', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      fixture.fetch.mockImplementation(
        respondWith(() => {
          return Response.json({ details: { error: 'Provider task failed' }, status: 'Error' });
        }),
      );
      expect((yield* waitFor(fixture, ref, 20)).error).toBe('Provider task failed');
    });
  });

  it.effect('does not repeat paid generation while waiting', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      yield* waitFor(fixture, ref, 5);
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(1);
    });
  });

  it.effect('does not return prompt/input data on pending checks', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      expect((yield* fixture.tool('compose_poll', ref)).input).toBeUndefined();
    });
  });

  it.effect('returns cached completion without waiting', () => {
    return Effect.gen(function* () {
      const { clock, fixture } = yield* polling;
      const { ref } = yield* fixture.completed;
      yield* waitFor(fixture, ref, 20);
      expect(clock.sleep).not.toHaveBeenCalled();
    });
  });

  it.effect.each([-1, 21, 0.5, '20'])('rejects invalid wait_seconds %j', (seconds) => {
    return Effect.gen(function* () {
      const { fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      expect((yield* fixture.toolError('compose_poll', { ...ref, wait_seconds: seconds })).message).toMatch(/^Invalid parameters for tool 'compose_poll'/u);
    });
  });

  it.effect('supports existing single-check calls without wait_seconds', () => {
    return Effect.gen(function* () {
      const { clock, fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      yield* fixture.tool('compose_poll', ref);
      expect(clock.sleep).not.toHaveBeenCalled();
    });
  });

  it.effect('does not wait when the polling URL is missing', () => {
    return Effect.gen(function* () {
      const { clock, fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      yield* reviseJson(fixture.bucket, jobKey(ref), (record) => {
        return Struct.omit(record, ['polling_url']);
      });
      expect((yield* waitFor(fixture, ref, 20)).polling.continue_polling).toBe(false);
      expect(clock.sleep).not.toHaveBeenCalled();
    });
  });

  it.effect('stops if the user deletes the job while waiting', () => {
    return Effect.gen(function* () {
      const { clock, fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      clock.sleep.mockReturnValue(Effect.asVoid(Effect.orDie(fixture.tool('compose_delete_generation', ref))));
      expect((yield* fixture.call('compose_poll', { ...ref, wait_seconds: 20 })).isError).toBe(true);
    });
  });
});
