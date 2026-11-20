import { DateTime, Duration, Effect, Ref, Schedule, Struct } from 'effect';

import type { resultDescriptor } from '@/features/generations/lib/stored-result';
import { Generation } from '@/features/generations/model/generation';
import { isSingleGeneration } from '@/features/generations/model/generation-record';
import { isGenerationPending } from '@/features/generations/model/generation-status';
import { requirePollWait } from '@/features/generations/model/poll-wait';
import { POLL_CHECK_INTERVAL, POLL_REQUEST_TIMEOUT } from '@/features/generations/model/polling-policy';
import { domain } from '@/shared/lib/domain-effect';
import { isPresentText } from '@/shared/lib/present-text';
import type { GenerationRef } from '@/shared/model/identifiers';
import type { StudioFailure } from '@/shared/model/studio-failures';

/**
 * The generation state a poll check returns: the stored generation while it is pending or failed, or the result
 * descriptor once it is ready.
 */
type PollState = Generation | ReturnType<typeof resultDescriptor>;

/**
 * Checks a generation once with the given provider timeout and returns its latest state.
 */
type PollCheck<Requirements> = (ref: GenerationRef, timeout: Duration.Duration) => Effect.Effect<PollState, StudioFailure, Requirements>;

/**
 * Everything a bounded wait needs to run further checks before its deadline.
 */
interface PollWindow<Requirements> {
  readonly check: PollCheck<Requirements>;
  readonly deadline: DateTime.Utc;
  readonly ref: GenerationRef;
}

/**
 * Whether another check could change the state: the generation is still pending and has a polling URL.
 */
const canContinue = (state: PollState) => {
  if (!isSingleGeneration(state)) {
    return false;
  }

  return isGenerationPending(state.status) && isPresentText(state.pollingUrl);
};

/**
 * Provider timeout for one check, capped by both the per-request limit and the time left in the wait.
 */
const requestTimeout = (remaining: Duration.Duration) => {
  return Duration.clamp(remaining, { maximum: POLL_REQUEST_TIMEOUT, minimum: Duration.millis(1) });
};

/**
 * A poll state as plain data, which the poll outcome schema narrows to what clients see; ready results pass through
 * unchanged.
 */
const pollSummary = (state: PollState) => {
  if (!isSingleGeneration(state)) {
    return state;
  }

  return Struct.pick(state, Struct.keys(Generation.fields));
};

/**
 * Whether and when a client should check a generation again: after the check interval while it can still change,
 * never once it cannot.
 */
const pollingGuidance = (state: PollState) => {
  if (!canContinue(state)) {
    return { continuePolling: false };
  }

  return { continuePolling: true, retryAfterSeconds: Duration.toSeconds(POLL_CHECK_INTERVAL) };
};

/**
 * Adds polling guidance to a state, telling clients whether and when to check again.
 */
const pollingResponse = (state: PollState) => {
  return { ...pollSummary(state), polling: pollingGuidance(state) };
};

/**
 * The pause before each further check: spaced by the check interval, continuing only while the generation can
 * still change and the next check can start before the deadline. It passes every observed state through, so the
 * schedule ends with the latest one.
 */
const pollSchedule = (deadline: DateTime.Utc) => {
  return Schedule.spaced(POLL_CHECK_INTERVAL).pipe(
    Schedule.setInputType<PollState>(),
    Schedule.passthrough,
    Schedule.while(({ input, now }) => {
      const nextCheck = DateTime.addDuration(DateTime.makeUnsafe(now), POLL_CHECK_INTERVAL);

      return canContinue(input) && DateTime.isLessThan(nextCheck, deadline);
    }),
  );
};

/**
 * Checks again with the budget left before the deadline. A timer that woke at or after the deadline starts no
 * check and keeps the latest state.
 */
const checkAgain = Effect.fnUntraced(function* <Requirements>({ check, deadline, ref }: PollWindow<Requirements>, latest: Ref.Ref<PollState>): Effect.fn.Return<PollState, StudioFailure, Requirements> {
  const now = yield* DateTime.now;
  const remaining = DateTime.distance(now, deadline);

  if (!Duration.isPositive(remaining)) {
    return yield* Ref.get(latest);
  }

  const state = yield* check(ref, requestTimeout(remaining));
  yield* Ref.set(latest, state);

  return state;
});

/**
 * Keeps checking a pending generation on the poll schedule until it settles or the wait window closes,
 * returning the last state.
 */
const checkUntilDeadline = Effect.fn('Generations.checkUntilDeadline')(function* <Requirements>(window: PollWindow<Requirements>, first: PollState): Effect.fn.Return<PollState, StudioFailure, Requirements> {
  const latest = yield* Ref.make(first);

  return yield* Effect.scheduleFrom(checkAgain(window, latest), first, pollSchedule(window.deadline));
});

/**
 * Checks a generation and, when `seconds` is positive, keeps checking on the Effect clock within that window so
 * clients can wait for a result in one call instead of polling rapidly.
 */
export const waitForGeneration = Effect.fn('Generations.waitForGeneration')(function* <Requirements>(
  ref: GenerationRef,
  seconds: number,
  check: PollCheck<Requirements>,
): Effect.fn.Return<ReturnType<typeof pollingResponse>, StudioFailure, Requirements> {
  const wait = yield* domain(() => {
    return requirePollWait(seconds);
  });

  if (Duration.isZero(wait)) {
    const state = yield* check(ref, POLL_REQUEST_TIMEOUT);

    return pollingResponse(state);
  }

  const now = yield* DateTime.now;
  const first = yield* check(ref, requestTimeout(wait));
  const state = yield* checkUntilDeadline({ check, deadline: DateTime.addDuration(now, wait), ref }, first);

  return pollingResponse(state);
});
