import { type Duration, Effect, Function, Option, Predicate } from 'effect';

import { loadSavedBflKey } from '#src/features/connections/lib/saved-bfl-key.ts';
import { saveLiveRecord } from '#src/features/generations/lib/live-records.ts';
import { resultDescriptor, type StoredResult } from '#src/features/generations/lib/stored-result.ts';
import { DerivedFileSchema } from '#src/features/generations/model/derived-file.ts';
import { type GenerationEvents, GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import type { Generator } from '#src/features/generations/model/image-generator.ts';
import { POLL_REQUEST_TIMEOUT } from '#src/features/generations/model/polling-policy.ts';
import type { PreviewPreparation } from '#src/features/generations/model/preview-preparation.ts';
import { type BflPollingUrl, deliveredSample } from '#src/features/generations/model/provider-outcome.ts';
import { isPresentText } from '#src/shared/lib/present-text.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * Shown when polling a submitted job finds the BFL key missing, which blocks resuming it.
 */
const RECONNECT_BFL = 'Reconnect BFL to resume';

/**
 * The collaborators an observation uses: the provider it asks, the stored result it fills, the preparation of that
 * result's previews and domain events to announce completion.
 */
export interface ObservationServices {
  readonly events: (typeof GenerationEvents)['Service'];
  readonly generator: (typeof Generator)['Service'];
  readonly previews: (typeof PreviewPreparation)['Service'];
  readonly storedResult: (typeof StoredResult)['Service'];
}

/**
 * One provider check: the BFL polling URL and the request timeout.
 */
interface ProviderCheck {
  readonly pollingUrl: BflPollingUrl;
  readonly timeout: Duration.Duration;
}

/**
 * Whether a failed download found the result's delivery expired.
 */
const isResultExpired = (failure: StudioFailure) => {
  if (!Predicate.isTagged(failure, 'BflError')) {
    return false;
  }

  return Predicate.isTagged(failure.reason, 'BflResultExpired');
};

/**
 * Saves the generation as rejected because its result expired before it was fetched, which releases its draft.
 */
const recordExpiry = Effect.fn('Generations.recordExpiry')(function* (generation: Generation) {
  const expired = generation.expired();

  // The download is interruptible; the recorded outcome finishes despite a disconnect.
  yield* Effect.uninterruptible(saveLiveRecord(expired));

  return expired;
});

/**
 * Downloads the finished image from BFL and stores it together with the generation record that points at it, unless
 * the generation was deleted meanwhile. A result whose delivery expired is recorded as such instead (`Generation.expired`).
 */
const storeResult = Effect.fn('Generations.storeResult')(function* (services: ObservationServices, generation: Generation, sample: string | undefined) {
  const fetched = yield* services.generator.download(sample).pipe(Effect.asSome, Effect.catchIf(isResultExpired, Function.constant(Effect.succeedNone)));

  if (Option.isNone(fetched)) {
    return yield* recordExpiry(generation);
  }

  const image = fetched.value;
  const downloaded = generation.downloaded(sample ?? '');

  // The download above is interruptible; storing the image with the record that points at it finishes despite a disconnect.
  yield* Effect.uninterruptible(
    services.storedResult.store(
      DerivedFileSchema.cases.Original.make({
        generation: downloaded,
        image,
      }),
    ),
  );

  return downloaded;
});

/**
 * Asks BFL for the generation's progress and saves it, storing the image as soon as it is ready.
 */
const observeProvider = Effect.fn('Generations.observeProvider')(function* (services: ObservationServices, generation: Generation, { pollingUrl, timeout }: ProviderCheck) {
  const key = yield* loadSavedBflKey(RECONNECT_BFL);
  const observation = yield* services.generator.poll(pollingUrl, key, timeout);
  const observed = generation.observe(observation);

  // The provider check above is interruptible; the saved progress finishes despite a disconnect.
  if (!observed.isReady) {
    yield* Effect.uninterruptible(saveLiveRecord(observed));

    return observed;
  }

  return yield* storeResult(services, observed, Option.getOrUndefined(deliveredSample(observation)));
});

/**
 * Polls BFL for a generation without a stored result and saves the outcome; once the result is ready it is announced,
 * its previews are prepared and it is described.
 */
const refreshFromProvider = Effect.fn('Generations.refreshFromProvider')(function* (services: ObservationServices, generation: Generation, timeout: Duration.Duration) {
  const { pollingUrl } = generation;

  if (!isPresentText(pollingUrl)) {
    return generation;
  }

  const observed = yield* observeProvider(services, generation, {
    pollingUrl,
    timeout,
  });

  if (!observed.isReady) {
    return observed;
  }

  yield* services.events.publish(
    GenerationEventSchema.cases.GenerationCompleted.make({
      ref: observed.ref,
    }),
  );
  yield* services.previews.prepare(observed.ref);
  const ready = yield* services.storedResult.ready(observed.ref);

  return resultDescriptor(ready);
});

/**
 * Builds the check of one generation: a stored result is described once its previews are prepared, which costs one
 * cache lookup when they already are; otherwise BFL is polled and the outcome saved. It leaves the generation's group alone, so a group poll can check several members and project once.
 */
export const observeOperation = (services: ObservationServices) => {
  return Effect.fn('Generations.observe')(function* (ref: GenerationRef, requestedTimeout?: Duration.Duration) {
    const { generation, result } = yield* services.storedResult.lookup(ref);

    if (Option.isSome(result)) {
      yield* services.previews.prepare(ref);

      return resultDescriptor(result.value);
    }

    return yield* refreshFromProvider(services, generation, requestedTimeout ?? POLL_REQUEST_TIMEOUT);
  });
};
