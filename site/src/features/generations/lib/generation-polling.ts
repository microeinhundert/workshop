import { Clock, Duration, Effect, Ref, Schedule } from 'effect';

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
  readonly error?: null | string | undefined;
  readonly id: string;
  readonly message?: string | undefined;
  readonly polling_url?: string | undefined;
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
 * The pause before each further check: spaced by the check interval, continuing only while the generation can
 * still change and the next check can start before the deadline. It passes every observed state through, so the
 * schedule ends with the latest one.
 */
const pollSchedule = (deadline: number) => {
  return Schedule.spaced(POLL_CHECK_INTERVAL).pipe(
    Schedule.setInputType<PollState>(),
    Schedule.passthrough,
    Schedule.while(({ input, now }) => {
      return canContinue(input) && now + Duration.toMillis(POLL_CHECK_INTERVAL) < deadline;
    }),
  );
};

/**
 * Checks again with the budget left before the deadline. A timer that woke at or after the deadline starts no
 * check and keeps the latest state.
 */
const checkAgain = <Requirements>({ check, deadline, ref }: PollWindow<Requirements>, latest: Ref.Ref<PollState>) => {
  return Effect.gen(function* () {
    const remaining = deadline - (yield* Clock.currentTimeMillis);

    if (remaining <= 0) {
      return yield* Ref.get(latest);
    }

    return yield* check(ref, requestTimeout(remaining)).pipe(
      Effect.tap((state) => {
        return Ref.set(latest, state);
      }),
    );
  });
};

/**
 * Keeps checking a pending generation on the poll schedule until it settles or the wait window closes,
 * returning the last state.
 */
const checkUntilDeadline = Effect.fn('Generations.checkUntilDeadline')(function* <Requirements>(window: PollWindow<Requirements>, first: PollState) {
  const latest = yield* Ref.make(first);

  return yield* Effect.scheduleFrom(checkAgain(window, latest), first, pollSchedule(window.deadline));
});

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
    const deadline = (yield* Clock.currentTimeMillis) + waitMs;
    const first = yield* check(ref, requestTimeout(waitMs));
    const state = yield* checkUntilDeadline({ check, deadline, ref }, first);

    return pollingResponse(state);
  });
};
