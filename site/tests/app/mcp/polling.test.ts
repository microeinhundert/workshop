import { describe, it } from '@effect/vitest';
import { Array, Effect, MutableRef, Predicate } from 'effect';
import { expect, vi } from 'vite-plus/test';

import type { WireRef } from '#tests/helpers/addresses.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import { readyOutcome } from '#tests/helpers/tool-outcomes.ts';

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
 * Polls a generation, waiting up to the given number of seconds for it to finish.
 */
const waitFor = (fixture: Studio, ref: WireRef, seconds: number) => {
  return fixture.tool('compose_poll', { ...ref, wait_seconds: seconds });
};

describe('Generation polling tool contract', () => {
  it.effect('returns the detail-page URL once finished', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      MutableRef.set(fixture.state.ready, true);
      const outcome = yield* Effect.flatMap(waitFor(fixture, ref, 20), readyOutcome);
      expect(outcome.result.view_url).toMatch(new RegExp(`/${ref.draft_id}/${ref.request_id}$`, 'u'));
    });
  });

  it.effect('does not return prompt/input data on pending checks', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      const result = yield* fixture.call('compose_poll', ref);
      expect(Predicate.hasProperty(result.structuredContent, 'input')).toBe(false);
    });
  });

  it.effect('answers a pending check with the generation’s wire ids and no absent error, message or progress', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      const { structuredContent } = yield* fixture.call('compose_poll', ref);
      expect(structuredContent).toMatchObject({ ...ref, status: 'Pending' });
      expect(
        Array.map(['error', 'message', 'progress'], (key) => {
          return Predicate.hasProperty(structuredContent, key);
        }),
      ).toStrictEqual([false, false, false]);
    });
  });

  it.effect('tells a client to stop polling a finished generation without a retry delay', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      MutableRef.set(fixture.state.ready, true);
      const { structuredContent } = yield* fixture.call('compose_poll', { ...ref, wait_seconds: 20 });
      expect(structuredContent).toMatchObject({ polling: { continue_polling: false } });
      expect(Predicate.hasProperty(structuredContent, 'polling') && Predicate.hasProperty(structuredContent.polling, 'retry_after_seconds')).toBe(false);
    });
  });

  it.effect.each([-1, 21, 0.5, '20'])('rejects invalid wait_seconds %j', (seconds) => {
    return Effect.gen(function* () {
      const { fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      expect((yield* fixture.toolError('compose_poll', { ...ref, wait_seconds: seconds })).message).toMatch(/^Invalid parameters for tool 'compose_poll'/u);
    });
  });

  it.effect('rejects a generation address whose draft id is not an identifier', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      expect((yield* fixture.toolError('compose_poll', { ...ref, draft_id: '../other' })).message).toMatch(/^Invalid parameters for tool 'compose_poll'/u);
    });
  });

  it.effect('checks once without waiting when wait_seconds is omitted', () => {
    return Effect.gen(function* () {
      const { clock, fixture } = yield* polling;
      const { ref } = yield* fixture.submitted;
      yield* fixture.tool('compose_poll', ref);
      expect(clock.sleep).not.toHaveBeenCalled();
    });
  });
});
