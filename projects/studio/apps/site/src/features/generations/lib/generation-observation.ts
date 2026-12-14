import { DateTime, type Duration, Effect, Function, Option } from 'effect';

import { loadSavedBflKey } from '#src/features/connections/lib/saved-bfl-key.ts';
import { saveLiveGeneration } from '#src/features/generations/lib/live-records.ts';
import { resultDescriptor, type StoredResult } from '#src/features/generations/lib/stored-result.ts';
import { DerivedFileSchema } from '#src/features/generations/model/derived-file.ts';
import { type GenerationEvents, GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import { isGenerationFailed } from '#src/features/generations/model/generation-status.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import type { Generator } from '#src/features/generations/model/image-generator.ts';
import type { PreviewPreparation } from '#src/features/generations/model/preview-preparation.ts';
import { type BflPollingUrl, deliveredSample } from '#src/features/generations/model/provider-outcome.ts';
import { isPresentText } from '#src/shared/lib/present-text.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { Results } from '#src/shared/model/result-store.ts';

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
 * Saves what a check found of a generation that has no result, and answers the generation that stands afterwards: a
 * generation another check finished meanwhile keeps its stored result. A failure this save recorded removes whatever
 * original an earlier check stored without getting its record saved, so a generation that ended without an image
 * keeps none. The save and the removal finish despite a disconnect, since the provider call before them is
 * interruptible.
 */
const saveUnfinished = (generation: Generation) => {
  return Effect.uninterruptible(
    Effect.gen(function* () {
      const { isWritten, record } = yield* saveLiveGeneration(generation);

      if (isWritten && isGenerationFailed(record.status)) {
        const results = yield* Results;
        yield* results.remove(record.ref);
      }

      return record;
    }),
  );
};

/**
 * How long ago the generation was created, read from the clock: the age a refused download is judged by.
 */
const ageOf = Effect.fn('Generations.ageOf')(function* (generation: Generation) {
  const now = yield* DateTime.now;

  return DateTime.distance(generation.created, now);
});

/**
 * Downloads the finished image from BFL and stores it together with the generation record that points at it, unless the
 * generation was deleted meanwhile, and answers the generation that stands afterwards. The check whose save made the
 * generation ready announces it, in the same uninterruptible step as the save, so a disconnect loses neither and two
 * checks that download side by side announce it once. A result whose delivery expired is recorded as rejected instead
 * (`Generation.expired`), which releases its draft.
 */
const storeResult = Effect.fn('Generations.storeResult')(function* (services: ObservationServices, generation: Generation, sample: string | undefined) {
  const age = yield* ageOf(generation);

  const fetched = yield* services.generator.download(sample, age).pipe(Effect.asSome, Effect.catchReason('BflError', 'BflResultExpired', Function.constant(Effect.succeedNone)));

  if (Option.isNone(fetched)) {
    return yield* saveUnfinished(generation.expired());
  }

  const image = fetched.value;
  const downloaded = generation.downloaded(sample ?? '');

  // The download above is interruptible; storing the image with the record that points at it finishes despite a
  // disconnect.
  return yield* Effect.uninterruptible(
    Effect.gen(function* () {
      const { isWritten, record } = yield* services.storedResult.store(
        DerivedFileSchema.cases.Original.make({
          generation: downloaded,
          image,
        }),
      );

      if (isWritten && record.isReady) {
        yield* services.events.publish(
          GenerationEventSchema.cases.GenerationCompleted.make({
            ref: record.ref,
          }),
        );
      }

      return record;
    }),
  );
});

/**
 * Asks BFL for the generation's progress and saves it, storing the image as soon as it is ready. Answers the
 * generation that stands afterwards: progress saved late never replaces the result or the failure another check
 * stored while this one asked.
 */
const observeProvider = Effect.fn('Generations.observeProvider')(function* (services: ObservationServices, generation: Generation, { pollingUrl, timeout }: ProviderCheck) {
  const key = yield* loadSavedBflKey(RECONNECT_BFL);
  const observation = yield* services.generator.poll(pollingUrl, key, timeout);
  const observed = generation.observe(observation);

  if (!observed.isReady) {
    return yield* saveUnfinished(observed);
  }

  return yield* storeResult(services, observed, Option.getOrUndefined(deliveredSample(observation)));
});

/**
 * Polls BFL for a generation without a stored result and saves the outcome, unless it already ended without an image (a
 * failed generation, such as one whose result expired, is not checked again and keeps its record); once the result is
 * ready its previews are prepared and it is described.
 */
const refreshFromProvider = Effect.fn('Generations.refreshFromProvider')(function* (services: ObservationServices, generation: Generation, timeout: Duration.Duration) {
  const { pollingUrl } = generation;

  if (!isPresentText(pollingUrl) || isGenerationFailed(generation.status)) {
    return generation;
  }

  const observed = yield* observeProvider(services, generation, {
    pollingUrl,
    timeout,
  });

  if (!observed.isReady) {
    return observed;
  }

  yield* services.previews.prepare(observed.ref);
  const ready = yield* services.storedResult.ready(observed.ref);

  return resultDescriptor(ready);
});

/**
 * Builds the check of one generation: a stored result is described once its previews are prepared, which costs one
 * cache lookup when they already are; otherwise BFL is polled and the outcome saved. It leaves the generation's group
 * alone, so a group poll can check several members and project once.
 */
export const observeOperation = (services: ObservationServices) => {
  return Effect.fn('Generations.observe')(function* (ref: GenerationRef, timeout: Duration.Duration) {
    const { generation, result } = yield* services.storedResult.lookup(ref);

    if (Option.isSome(result)) {
      yield* services.previews.prepare(ref);

      return resultDescriptor(result.value);
    }

    return yield* refreshFromProvider(services, generation, timeout);
  });
};
