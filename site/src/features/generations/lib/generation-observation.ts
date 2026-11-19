import { type Duration, Effect, Option, Result } from 'effect';

import { type GenerationDependencies, requireBflKey } from '@/features/generations/lib/generation-dependencies';
import { requireGeneration, requireStoredResult, requireVisibleGeneration } from '@/features/generations/lib/guards';
import { resultDescriptor } from '@/features/generations/lib/result-descriptor';
import type { Generation } from '@/features/generations/model/generation';
import { POLL_REQUEST_TIMEOUT } from '@/features/generations/model/polling-policy';
import { domain } from '@/shared/lib/effects';
import { isPresentText } from '@/shared/lib/text';
import { DomainEventSchema } from '@/shared/model/domain-events';
import type { GenerationRef } from '@/shared/model/identity';

/**
 * Shown when polling a submitted job finds the BFL key missing, which blocks resuming it.
 */
const RECONNECT_BFL = 'Reconnect BFL to resume';

/**
 * One provider check: the BFL polling URL and the request timeout in milliseconds.
 */
interface ProviderCheck {
  readonly pollingUrl: string;
  readonly timeout: Duration.Duration;
}

/**
 * Downloads the finished image from BFL into result storage and records where it came from.
 */
const storeResult = Effect.fn('Generations.storeResult')(function* (dependencies: GenerationDependencies, generation: Generation, sample: string | undefined) {
  const image = yield* dependencies.generator.download(sample);
  yield* dependencies.results.put(generation.ref, image);

  return generation.downloaded(sample ?? '');
});

/**
 * Describes an already ready generation from storage, or returns nothing when it still needs a provider
 * check.
 */
const storedReadyResult = Effect.fn('Generations.storedReadyResult')(function* (dependencies: GenerationDependencies, generation: Generation) {
  if (!generation.isReady) {
    return Option.none();
  }

  const asset = yield* dependencies.results.head(generation.ref);

  return Option.map(asset, (storedAsset) => {
    return resultDescriptor(generation, storedAsset);
  });
});

/**
 * Asks BFL for the generation's progress and applies it, storing the image as soon as it is ready.
 */
const observeProvider = Effect.fn('Generations.observeProvider')(function* (dependencies: GenerationDependencies, generation: Generation, { pollingUrl, timeout }: ProviderCheck) {
  const key = yield* requireBflKey(dependencies, RECONNECT_BFL);
  const observation = yield* dependencies.generator.poll(pollingUrl, key, timeout);
  const observed = generation.observe(observation);

  if (!observed.isReady) {
    return observed;
  }

  return yield* storeResult(dependencies, observed, observation.result?.sample);
});

/**
 * Saves an observed generation. When it was deleted meanwhile, the freshly stored image is removed again and
 * the poll fails as not found.
 */
const saveObservation = Effect.fn('Generations.saveObservation')(function* (dependencies: GenerationDependencies, generation: Generation) {
  const isSaved = yield* dependencies.jobs.save(generation);

  if (isSaved) {
    return;
  }

  yield* dependencies.results.remove(generation.ref);
  const deleted = yield* dependencies.jobs.get(generation.ref);
  yield* domain(() => {
    return Result.flatMap(requireGeneration(deleted, 'Generation deleted'), requireVisibleGeneration);
  });
});

/**
 * Polls BFL for a generation without a stored result and saves the outcome, announcing and returning the stored
 * result once it is ready.
 */
const refreshFromProvider = Effect.fn('Generations.refreshFromProvider')(function* (dependencies: GenerationDependencies, generation: Generation, timeout: Duration.Duration) {
  const { polling_url: pollingUrl } = generation;

  if (!isPresentText(pollingUrl)) {
    return generation;
  }

  const observed = yield* observeProvider(dependencies, generation, { pollingUrl, timeout });
  yield* saveObservation(dependencies, observed);

  if (!observed.isReady) {
    return observed;
  }

  yield* dependencies.events.publish(DomainEventSchema.cases.GenerationCompleted.make({ ref: observed.ref }));
  const stored = yield* storedReadyResult(dependencies, observed);

  return yield* domain(() => {
    return requireStoredResult(stored);
  });
});

/**
 * Builds the operation that checks a generation once: stored results return immediately, otherwise BFL is
 * polled and the outcome saved.
 */
export const pollOperation = (dependencies: GenerationDependencies) => {
  return Effect.fn('Generations.poll')(function* (ref: GenerationRef, requestedTimeout?: Duration.Duration) {
    const generation = yield* dependencies.generationAccess.generation(ref);
    const stored = yield* storedReadyResult(dependencies, generation);

    if (Option.isSome(stored)) {
      return stored.value;
    }

    return yield* refreshFromProvider(dependencies, generation, requestedTimeout ?? POLL_REQUEST_TIMEOUT);
  });
};
