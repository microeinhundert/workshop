import { DateTime, Duration, Effect, Option, pipe, Predicate, Ref, Schedule, Schema, Struct } from 'effect';

import { isSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { isGenerationPending } from '#src/features/generations/model/generation-status.ts';
import type { UnlinkedPollOutcome, UnlinkedStoredResult } from '#src/features/generations/model/generation-views.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { requirePollWait } from '#src/features/generations/model/poll-wait.ts';
import { POLL_CHECK_INTERVAL, POLL_REQUEST_TIMEOUT, pollingGuidance } from '#src/features/generations/model/polling-policy.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { isPresentText } from '#src/shared/lib/present-text.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * The generation state a poll check returns: the stored generation while it is pending or failed, or the result
 * descriptor once it is ready.
 */
type PollState = Generation | UnlinkedStoredResult;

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
 * Whether the generation is still pending.
 */
const isStatusPending: Predicate.Predicate<Generation> = ({ status }) => {
  return isGenerationPending(status);
};

/**
 * Whether the generation is a submission in flight.
 */
const isSubmitting: Predicate.Predicate<Generation> = ({ status }) => {
  return status === 'Submitting';
};

/**
 * Whether the generation has a polling URL.
 */
const hasPollingUrl: Predicate.Predicate<Generation> = ({ pollingUrl }) => {
  return isPresentText(pollingUrl);
};

/**
 * Whether another check could change the generation: it is still pending and has a polling URL. A submission in flight
 * has no polling URL yet; the next check finds the URL or reads it as uncertain once it is a minute old.
 */
const isPollable: Predicate.Predicate<Generation> = pipe(isStatusPending, Predicate.and(Predicate.or(isSubmitting, hasPollingUrl)));

/**
 * Whether another check could change the state: it is an individual generation that is pollable.
 */
const canContinue = pipe(isSingleGeneration, Predicate.compose(isPollable));

/**
 * Provider timeout for one check, capped by both the per-request limit and the time left in the wait.
 */
const requestTimeout = (remaining: Duration.Duration) => {
  return Duration.clamp(remaining, {
    maximum: POLL_REQUEST_TIMEOUT,
    minimum: Duration.millis(1),
  });
};

/**
 * A poll state as plain data, which the poll outcome schema narrows to what clients see; ready results pass through
 * unchanged. A generation reports its progress only as the number BFL gives: whatever else the provider attaches to a
 * running job, such as a preview image, is a payload no client of a poll needs, and it would travel with every poll.
 */
const pollSummary = (state: PollState) => {
  if (!isSingleGeneration(state)) {
    return state;
  }

  return {
    ...Struct.pick(state, Struct.keys(Generation.fields)),
    progress: Option.filter(state.progress, Schema.is(Schema.Finite)),
  };
};

/**
 * Adds polling guidance to a state, telling clients whether and when to check again.
 */
const pollingResponse = (state: PollState): UnlinkedPollOutcome => {
  return {
    ...pollSummary(state),
    polling: pollingGuidance(canContinue(state)),
  };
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
export const waitForGeneration = Effect.fn('Generations.waitForGeneration')(function* <Requirements>(ref: GenerationRef, seconds: number, check: PollCheck<Requirements>): Effect.fn.Return<UnlinkedPollOutcome, StudioFailure, Requirements> {
  const wait = yield* domain(() => {
    return requirePollWait(seconds);
  });

  if (Duration.isZero(wait)) {
    const state = yield* check(ref, POLL_REQUEST_TIMEOUT);

    return pollingResponse(state);
  }

  const now = yield* DateTime.now;
  const first = yield* check(ref, requestTimeout(wait));

  const state = yield* checkUntilDeadline(
    {
      check,
      deadline: DateTime.addDuration(now, wait),
      ref,
    },
    first,
  );

  return pollingResponse(state);
});
