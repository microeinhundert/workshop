import { Duration, Effect, Option, Stream, Tuple } from 'effect';

import type { UnlinkedPollOutcome } from '#src/features/generations/model/generation-views.ts';
import { POLL_CHECK_INTERVAL } from '#src/features/generations/model/polling-policy.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * The check that follows a generation poll: one check interval later, while the generation can still change.
 */
const followingCheck = (outcome: UnlinkedPollOutcome) => {
  if (!outcome.polling.continuePolling) {
    return Option.none<Duration.Duration>();
  }

  return Option.some(POLL_CHECK_INTERVAL);
};

/**
 * Builds the operation that follows one generation while it generates: one poll right away, then one per check
 * interval until it settles. It never submits anything, and the stream lives only as long as its reader.
 */
export const generationProgressOperation = <Failure, Requirements>(poll: (ref: GenerationRef) => Effect.Effect<UnlinkedPollOutcome, Failure, Requirements>) => {
  return (ref: GenerationRef) => {
    return Stream.paginate(
      Duration.zero,
      Effect.fnUntraced(function* (delay: Duration.Duration) {
        yield* Effect.sleep(delay);
        const outcome = yield* poll(ref);

        return Tuple.make([outcome], followingCheck(outcome));
      }),
    );
  };
};
