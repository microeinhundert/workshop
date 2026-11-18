import { Clock, Duration, Effect, Number, Option } from 'effect';

import { requirePollWait } from '@/features/generations/lib/guards';
import type { resultDescriptor } from '@/features/generations/lib/result-descriptor';
import { isGenerationPending } from '@/features/generations/model/generation';
import { POLL_CHECK_INTERVAL, POLL_REQUEST_TIMEOUT } from '@/features/generations/model/polling-policy';
import { domain } from '@/shared/lib/effects';
import { isPresentText } from '@/shared/lib/text';
import type { StudioFailure } from '@/shared/model/errors';
import type { GenerationRef } from '@/shared/model/identity';

/**
 * A generation that a poll check found still in progress or failed: the stored record or its essentials.
 */
interface PendingState {
  readonly draft_id: string;
  readonly error?: null | string;
  readonly id: string;
  readonly message?: string;
  readonly polling_url?: string;
  readonly progress?: unknown;
  readonly status: string;
}

/**
 * The generation state a poll check returns: the progress of a pending generation, or a ready result descriptor.
 */
export type PollState = PendingState | ReturnType<typeof resultDescriptor>;

/**
 * Checks a generation once with the given provider timeout and returns its latest state.
 */
type PollCheck<Requirements> = (ref: GenerationRef, timeout: Duration.Duration) => Effect.Effect<PollState, StudioFailure, Requirements>;

/**
 * Everything a bounded wait needs to run further checks before its deadline.
 */
interface PollWindow<Requirements> {
  readonly check: PollCheck<Requirements>;
  readonly deadline: number;
  readonly ref: GenerationRef;
}

/**
 * Whether another check could change the state: the generation is still pending and has a polling URL.
 */
const canContinue = (state: PollState) => {
  if ('result' in state) {
    return false;
  }

  return isGenerationPending(state.status) && isPresentText(state.polling_url);
};

/**
 * Provider timeout for one check, capped by both the per-request limit and the time left in the wait.
 */
const requestTimeout = (remainingMs: number) => {
  return Duration.clamp(Duration.millis(Math.ceil(remainingMs)), { maximum: POLL_REQUEST_TIMEOUT, minimum: Duration.millis(1) });
};

/**
 * The client-facing fields of a poll state; ready results pass through unchanged.
 */
const pollSummary = (state: PollState) => {
  if ('result' in state) {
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
const nextCheck = Effect.fn('Generations.nextCheck')(function* <Requirements>({ check, deadline, ref }: PollWindow<Requirements>) {
  const startedAt = yield* Clock.currentTimeMillis;
  const delay = Number.clamp(deadline - startedAt, { maximum: Duration.toMillis(POLL_CHECK_INTERVAL), minimum: 0 });

  if (delay === 0) {
    return Option.none<PollState>();
  }

  yield* Effect.sleep(Duration.millis(delay));
  const wokeAt = yield* Clock.currentTimeMillis;
  const remaining = deadline - wokeAt;

  if (remaining <= 0) {
    return Option.none<PollState>();
  }

  return yield* check(ref, requestTimeout(remaining)).pipe(Effect.asSome);
});

/**
 * Keeps checking a pending generation until it settles or the wait window closes, returning the last state.
 */
const checkUntilDeadline = <Requirements>(window: PollWindow<Requirements>, state: PollState): Effect.Effect<PollState, StudioFailure, Requirements> => {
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
 * Checks a generation and, when `seconds` is positive, keeps checking on the Effect clock within that window so
 * clients can wait for a result in one call instead of polling rapidly.
 */
export const waitForGeneration = <Requirements>(ref: GenerationRef, seconds: number, check: PollCheck<Requirements>) => {
  return Effect.gen(function* () {
    yield* domain(() => {
      return requirePollWait(seconds);
    });

    if (seconds === 0) {
      const state = yield* check(ref, POLL_REQUEST_TIMEOUT);

      return pollingResponse(state);
    }

    const waitMs = Duration.toMillis(Duration.seconds(seconds));
    const startedAt = yield* Clock.currentTimeMillis;
    const deadline = startedAt + waitMs;
    const first = yield* check(ref, requestTimeout(waitMs));
    const state = yield* checkUntilDeadline({ check, deadline, ref }, first);

    return pollingResponse(state);
  });
};
