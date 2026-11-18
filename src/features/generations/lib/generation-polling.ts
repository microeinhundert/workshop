import { Effect, Option } from 'effect';

import { requirePollWait } from '@/features/generations/lib/guards';
import { isGenerationPending } from '@/features/generations/model/generation';
import { POLL_CHECK_INTERVAL_MS, POLL_REQUEST_TIMEOUT_MS } from '@/features/generations/model/polling-policy';
import { isPresentText } from '@/features/generations/model/text';
import { domain } from '@/shared/lib/effects';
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
 * Whether another check could change the state: the generation is still pending and has a polling URL.
 */
const canContinue = (state: PollState) => {
  return isGenerationPending(state.status) && isPresentText(state.polling_url);
};

/**
 * Provider timeout for one check, capped by both the per-request limit and the time left in the wait.
 */
const requestTimeout = (remainingMs: number) => {
  return Math.max(1, Math.ceil(Math.min(POLL_REQUEST_TIMEOUT_MS, remainingMs)));
};

/**
 * The client-facing fields of a poll state; ready results pass through unchanged.
 */
const pollSummary = (state: PollState) => {
  if (state.result !== undefined) {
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
      retry_after_seconds: isActive ? POLL_CHECK_INTERVAL_MS / 1000 : null,
    },
  };
};

/**
 * Sleeps until the next check and runs it, or returns nothing when the deadline leaves no time for another
 * check.
 */
const nextCheck = Effect.fn('Generations.nextCheck')(function* ({ check, deadline, ref, time }: PollWindow) {
  const delay = Math.min(POLL_CHECK_INTERVAL_MS, Math.max(0, deadline - (yield* time.millis)));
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
const checkUntilDeadline = Effect.fn('Generations.checkUntilDeadline')(function* (window: PollWindow, initial: PollState) {
  let state = initial;
  while (canContinue(state)) {
    const next = yield* nextCheck(window);
    if (Option.isNone(next)) {
      return state;
    }
    state = next.value;
  }
  return state;
});

/**
 * Checks a generation and, when `seconds` is positive, keeps checking within that window so clients can
 * wait for a result in one call instead of polling rapidly.
 */
export const waitForGeneration = (ref: GenerationRef, seconds: number, time: TimeSource, check: PollCheck) => {
  return Effect.gen(function* () {
    yield* domain(() => {
      return requirePollWait(seconds);
    });
    if (seconds === 0) {
      const state = yield* check(ref, POLL_REQUEST_TIMEOUT_MS);
      return pollingResponse(state);
    }
    const deadline = (yield* time.millis) + seconds * 1000;
    const first = yield* check(ref, requestTimeout(seconds * 1000));
    const state = yield* checkUntilDeadline({ check, deadline, ref, time }, first);
    return pollingResponse(state);
  });
};
