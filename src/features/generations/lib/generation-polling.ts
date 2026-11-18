import { Duration, Effect, Number, Option, Predicate } from 'effect';

import { requirePollWait } from '@/features/generations/lib/guards';
import { isGenerationPending } from '@/features/generations/model/generation';
import { POLL_CHECK_INTERVAL_MS, POLL_REQUEST_TIMEOUT_MS } from '@/features/generations/model/polling-policy';
import { domain } from '@/shared/lib/effects';
import { isPresentText } from '@/shared/lib/text';
import type { GenerationRef } from '@/shared/model/identity';
import type { Operation, TimeSource } from '@/shared/model/ports';

/**
 * The generation state a poll check returns: either the stored record or a ready result descriptor.
 */
export interface PollState {
  draft_id: string;
  error?: null | string;
  id: string;
  message?: string;
  polling_url?: string;
  progress?: unknown;
  resolution?: string;
  result?: {
    available: boolean;
    fetch_url: null | string;
    mime: string;
    size_bytes: number;
  };
  status: string;
}

/**
 * Checks a generation once with the given provider timeout and returns its latest state.
 */
type PollCheck = (ref: GenerationRef, timeout: number) => Operation<PollState>;

/**
 * Everything a bounded wait needs to run further checks before its deadline.
 */
interface PollWindow {
  check: PollCheck;
  deadline: number;
  ref: GenerationRef;
  time: TimeSource;
}

/**
 * Pause between provider checks, as a duration.
 */
const POLL_CHECK_INTERVAL = Duration.millis(POLL_CHECK_INTERVAL_MS);

/**
 * Whether another check could change the state: the generation is still pending and has a polling URL.
 */
const canContinue = (state: PollState) => {
  return isGenerationPending(state.status) && isPresentText(state.polling_url);
};

/**
 * Provider timeout for one check, capped by both the per-request limit and the time left in the wait.
 */
const requestTimeout = (remainingMs: number) => {
  return Number.clamp(Math.ceil(remainingMs), { maximum: POLL_REQUEST_TIMEOUT_MS, minimum: 1 });
};

/**
 * The client-facing fields of a poll state; ready results pass through unchanged.
 */
const pollSummary = (state: PollState) => {
  if (Predicate.isNotUndefined(state.result)) {
    return state;
  }

  return {
    draft_id: state.draft_id,
    error: state.error ?? null,
    id: state.id,
    message: state.message ?? null,
    progress: state.progress ?? null,
    status: state.status,
  };
};

/**
 * Adds polling guidance to a state, telling clients whether and when to check again.
 */
const pollingResponse = (state: PollState) => {
  const isActive = canContinue(state);

  return {
    ...pollSummary(state),
    polling: {
      continue_polling: isActive,
      retry_after_seconds: isActive ? Duration.toSeconds(POLL_CHECK_INTERVAL) : null,
    },
  };
};

/**
 * Sleeps until the next check and runs it, or returns nothing when the deadline leaves no time for another
 * check.
 */
const nextCheck = Effect.fn('Generations.nextCheck')(function* ({ check, deadline, ref, time }: PollWindow) {
  const delay = Number.clamp(deadline - (yield* time.millis), { maximum: POLL_CHECK_INTERVAL_MS, minimum: 0 });

  if (delay === 0) {
    return Option.none<PollState>();
  }

  yield* time.sleep(delay);
  const remaining = deadline - (yield* time.millis);

  if (remaining <= 0) {
    return Option.none<PollState>();
  }

  return Option.some(yield* check(ref, requestTimeout(remaining)));
});

/**
 * Keeps checking a pending generation until it settles or the wait window closes, returning the last state.
 */
const checkUntilDeadline = (window: PollWindow, state: PollState): Operation<PollState> => {
  return Effect.gen(function* () {
    if (!canContinue(state)) {
      return state;
    }

    const next = yield* nextCheck(window);

    if (Option.isNone(next)) {
      return state;
    }

    return yield* checkUntilDeadline(window, next.value);
  });
};

/**
 * The clock and status check a bounded wait polls with.
 */
interface PollingDependencies {
  readonly check: PollCheck;
  readonly time: TimeSource;
}

/**
 * Checks a generation and, when `seconds` is positive, keeps checking within that window so clients can
 * wait for a result in one call instead of polling rapidly.
 */
export const waitForGeneration = (ref: GenerationRef, seconds: number, { check, time }: PollingDependencies) => {
  return Effect.gen(function* () {
    yield* domain(() => {
      return requirePollWait(seconds);
    });

    if (seconds === 0) {
      const state = yield* check(ref, POLL_REQUEST_TIMEOUT_MS);

      return pollingResponse(state);
    }

    const waitMs = Duration.toMillis(Duration.seconds(seconds));
    const deadline = (yield* time.millis) + waitMs;
    const first = yield* check(ref, requestTimeout(waitMs));
    const state = yield* checkUntilDeadline({ check, deadline, ref, time }, first);

    return pollingResponse(state);
  });
};
