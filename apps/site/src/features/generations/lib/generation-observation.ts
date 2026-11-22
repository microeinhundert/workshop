import { type Duration, Effect, Option } from 'effect';

import { requireSavedBflKey } from '#src/features/connections/lib/saved-bfl-key.ts';
import { saveLiveRecord } from '#src/features/generations/lib/live-records.ts';
import { resultDescriptor, type StoredResult } from '#src/features/generations/lib/stored-result.ts';
import { DerivedFileSchema } from '#src/features/generations/model/derived-file.ts';
import { type GenerationEvents, GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import type { Generator } from '#src/features/generations/model/image-generator.ts';
import { POLL_REQUEST_TIMEOUT } from '#src/features/generations/model/polling-policy.ts';
import { type BflPollingUrl, deliveredSample } from '#src/features/generations/model/provider-outcome.ts';
import { isPresentText } from '#src/shared/lib/present-text.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * Shown when polling a submitted job finds the BFL key missing, which blocks resuming it.
 */
const RECONNECT_BFL = 'Reconnect BFL to resume';

/**
 * The collaborators an observation uses: the provider it asks, the stored result it fills and domain events to
 * announce completion.
 */
interface ObservationServices {
  readonly events: (typeof GenerationEvents)['Service'];
  readonly generator: (typeof Generator)['Service'];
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
 * Downloads the finished image from BFL and stores it together with the generation record that points at it, unless
 * the generation was deleted meanwhile.
 */
const storeResult = Effect.fn('Generations.storeResult')(function* (services: ObservationServices, generation: Generation, sample: string | undefined) {
  const image = yield* services.generator.download(sample);
  const downloaded = generation.downloaded(sample ?? '');
  yield* services.storedResult.store(
    DerivedFileSchema.cases.Original.make({
      generation: downloaded,
      image,
    }),
  );

  return downloaded;
});

/**
 * Asks BFL for the generation's progress and saves it, storing the image as soon as it is ready.
 */
const observeProvider = Effect.fn('Generations.observeProvider')(function* (services: ObservationServices, generation: Generation, { pollingUrl, timeout }: ProviderCheck) {
  const key = yield* requireSavedBflKey(RECONNECT_BFL);
  const observation = yield* services.generator.poll(pollingUrl, key, timeout);
  const observed = generation.observe(observation);

  if (!observed.isReady) {
    yield* saveLiveRecord(observed);

    return observed;
  }

  return yield* storeResult(services, observed, Option.getOrUndefined(deliveredSample(observation)));
});

/**
 * Polls BFL for a generation without a stored result and saves the outcome, announcing and describing the stored
 * result once it is ready.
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
  const ready = yield* services.storedResult.ready(observed.ref);

  return resultDescriptor(ready);
});

/**
 * Builds the check of one generation: a stored result is described immediately, otherwise BFL is polled and the
 * outcome saved. It leaves the generation's group alone, so a group poll can check several members and project once.
 */
export const observeOperation = (services: ObservationServices) => {
  return Effect.fn('Generations.observe')(function* (ref: GenerationRef, requestedTimeout?: Duration.Duration) {
    const { generation, result } = yield* services.storedResult.lookup(ref);

    if (Option.isSome(result)) {
      return resultDescriptor(result.value);
    }

    return yield* refreshFromProvider(services, generation, requestedTimeout ?? POLL_REQUEST_TIMEOUT);
  });
};
