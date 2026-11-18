import { Array, Context, Effect, Layer, Option, Predicate, Result } from 'effect';

import { requireBflConnection } from '@/features/connections/lib/guards';
import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import type { Composition } from '@/features/drafts/model/composition';
import { Compositions } from '@/features/drafts/model/ports';
import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { waitForGeneration } from '@/features/generations/lib/generation-polling';
import { requireGalleryCursor, requireGeneration, requireStoredResult, requireVisibleGeneration } from '@/features/generations/lib/guards';
import { resultDescriptor } from '@/features/generations/lib/result-descriptor';
import { requireSingleGeneration, requireUnreservedRequestId } from '@/features/generations/model/bulk-generation';
import { Generation } from '@/features/generations/model/generation';
import { POLL_REQUEST_TIMEOUT_MS } from '@/features/generations/model/polling-policy';
import { type GenerationRecord, Generations } from '@/features/generations/model/ports';
import { domain } from '@/shared/lib/effects';
import { isPresentText } from '@/shared/lib/text';
import { GenerationRef } from '@/shared/model/identity';
import { Credentials, type GenerationImages, Generator, Results, Time } from '@/shared/model/ports';

/**
 * Shown when a new submission is attempted before a BFL key was saved.
 */
const CONNECT_BFL = 'Connect BFL on the private setup page first';

/**
 * Shown when polling a submitted job finds the BFL key missing, which blocks resuming it.
 */
const RECONNECT_BFL = 'Reconnect BFL to resume';

/**
 * Group context for a member submission: the group's composition snapshot and the member's position.
 */
interface BulkSubmission {
  composition: Composition;
  id: string;
  index: number;
}

/**
 * A generation to validate before submission: its reference, the composition it renders and its group
 * context when it belongs to a bulk generation.
 */
interface SubmissionRequest {
  bulk: BulkSubmission | undefined;
  composition: Composition;
  ref: GenerationRef;
}

/**
 * One provider check: the BFL polling URL and the request timeout in milliseconds.
 */
interface ProviderCheck {
  pollingUrl: string;
  timeout: number;
}

/**
 * A validated generation ready to be claimed and sent to BFL.
 */
interface PreparedSubmission {
  bulk: BulkSubmission | undefined;
  generation: Generation;
  key: string;
  submission: { images: GenerationImages; prompt: string; resolution: string };
}

/**
 * Restores the caller's interruptibility for one effect inside an uninterruptible region.
 */
type Restore = <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => Effect.Effect<Success, Failure, Requirements>;

/**
 * Fails unless the record is an individual generation, then turns it into a deletion tombstone.
 */
const requireDeletableGeneration = (found: GenerationRecord | null, now: string) => {
  return Result.gen(function* () {
    const record = yield* requireGeneration(found);
    const generation = yield* requireSingleGeneration(record);
    generation.delete(now);

    return generation;
  });
};

/**
 * Fails unless a member's group still exists and is not deleted.
 */
const requireVisibleParent = (parent: GenerationRecord | null) => {
  return Result.gen(function* () {
    const record = yield* requireGeneration(parent);

    return yield* requireVisibleGeneration(record);
  });
};

/**
 * Resolves every port the generation operations use, so each operation receives one dependency record.
 */
const loadDependencies = Effect.gen(function* () {
  return {
    compositions: yield* Compositions,
    credentials: yield* Credentials,
    draftAccess: yield* DraftAccess,
    drafts: yield* DraftService,
    generationAccess: yield* GenerationAccess,
    generator: yield* Generator,
    jobs: yield* Generations,
    results: yield* Results,
    time: yield* Time,
  };
});

/**
 * The ports and services the generation operations depend on.
 */
type GenerationDependencies = Effect.Success<typeof loadDependencies>;

/**
 * Reads the saved BFL key, failing with the given message when none is connected.
 */
const requireBflKey = Effect.fn('Generations.requireBflKey')(function* (dependencies: GenerationDependencies, message: string) {
  const storedKey = yield* dependencies.credentials.get();

  return yield* domain(() => {
    return requireBflConnection(storedKey, message);
  });
});

/**
 * Builds the operation that lists one draft's generation history, newest page first.
 */
const historyOperation = (dependencies: GenerationDependencies) => {
  return Effect.fn('Generations.history')(function* (id: string, cursor?: string) {
    const composition = yield* dependencies.draftAccess.composition(id);
    const page = yield* dependencies.jobs.list(id, cursor);

    return {
      draft_id: id,
      generations: Array.map(page.items, (record) => {
        return record.summary();
      }),
      next_cursor: page.cursor,
      parent: composition.parent,
    };
  });
};

/**
 * Builds the operation that lists generations across all drafts for the gallery.
 */
const listOperation = (dependencies: GenerationDependencies) => {
  return Effect.fn('Generations.list')(function* (cursor?: string) {
    yield* domain(() => {
      return requireGalleryCursor(cursor);
    });
    const page = yield* dependencies.jobs.listAll(cursor);

    return {
      generations: Array.map(page.items, (record) => {
        return record.gallerySummary();
      }),
      next_cursor: page.cursor,
    };
  });
};

/**
 * Builds the operation that deletes an individual generation and its stored image. It does not cancel or
 * refund a running BFL job.
 */
const deleteOperation = (dependencies: GenerationDependencies) => {
  return Effect.fn('Generations.delete')(function* (ref: GenerationRef) {
    yield* dependencies.draftAccess.composition(ref.draftId);
    const found = yield* dependencies.jobs.get(ref);
    const now = yield* dependencies.time.timestamp;

    const generation = yield* domain(() => {
      return requireDeletableGeneration(found, now);
    });

    yield* dependencies.jobs.save(generation);
    yield* dependencies.results.remove(ref);

    return { ...ref.toJSON(), deleted: true, status: 'Deleted' };
  });
};

/**
 * Validates a new submission and creates its generation record, checking scope, input, references and the
 * BFL connection before anything is claimed.
 */
const prepareSubmission = Effect.fn('Generations.prepareSubmission')(function* (dependencies: GenerationDependencies, { bulk, composition, ref }: SubmissionRequest) {
  if (Predicate.isUndefined(bulk)) {
    yield* domain(() => {
      return requireUnreservedRequestId(ref);
    });
  }

  const input = yield* domain(() => {
    return composition.generationInput();
  });

  const images = yield* dependencies.drafts.loadReferences(composition.references);
  const key = yield* requireBflKey(dependencies, CONNECT_BFL);
  const now = yield* dependencies.time.timestamp;

  const generation = yield* domain(() => {
    return Generation.start({ bulk, input: input.snapshot, now, ref, submittedPrompt: input.prompt });
  });

  const submission = { images, prompt: input.prompt, resolution: input.snapshot.resolution };

  return { bulk, generation, key, submission };
});

/**
 * Saves the submitted generation, or returns the stored record when a concurrent writer got there first.
 * Individual submissions also mark their draft as submitted.
 */
const recordSubmission = Effect.fn('Generations.recordSubmission')(function* (dependencies: GenerationDependencies, generation: Generation, bulk: BulkSubmission | undefined) {
  const { ref } = generation;
  const isSaved = yield* dependencies.jobs.save(generation);

  if (!isSaved) {
    const saved = yield* dependencies.jobs.get(ref);

    const record = yield* domain(() => {
      return requireGeneration(saved);
    });

    return record.toJSON();
  }

  if (Predicate.isUndefined(bulk)) {
    yield* dependencies.compositions.markSubmitted(ref.draftId, ref.requestId, yield* dependencies.time.timestamp);
  }

  return generation.toJSON();
});

/**
 * Fails when a member's group was deleted after the member was claimed, so no paid submission is sent for
 * a removed group.
 */
const requireLiveGroup = Effect.fn('Generations.requireLiveGroup')(function* (dependencies: GenerationDependencies, ref: GenerationRef, bulk: BulkSubmission) {
  const parent = yield* dependencies.jobs.get(new GenerationRef(ref.draftId, bulk.id));
  yield* domain(() => {
    return requireVisibleParent(parent);
  });
});

/**
 * Claims the generation and submits it to BFL. Only the BFL call is interruptible; any submission failure
 * marks the outcome uncertain instead of retrying, because a retry could be charged twice.
 */
const submitClaimed = Effect.fn('Generations.submitClaimed')(function* (dependencies: GenerationDependencies, prepared: PreparedSubmission, restore: Restore) {
  const { bulk, generation, key, submission } = prepared;
  const isClaimed = yield* dependencies.jobs.claim(generation);

  if (!isClaimed) {
    const claimed = Option.fromNullOr(yield* dependencies.jobs.get(generation.ref));

    return Option.getOrElse(claimed, () => {
      return generation;
    }).toJSON();
  }

  if (Predicate.isNotUndefined(bulk)) {
    yield* requireLiveGroup(dependencies, generation.ref, bulk);
  }

  yield* restore(dependencies.generator.submit(submission, key)).pipe(
    Effect.matchCause({
      onFailure: () => {
        generation.uncertain();
      },
      onSuccess: (result) => {
        generation.submitted(result);
      },
    }),
  );

  return yield* recordSubmission(dependencies, generation, bulk);
});

/**
 * Builds the operation that submits a generation once per request ID; repeated calls return the existing
 * record instead of paying for a second submission.
 */
const submitOperation = (dependencies: GenerationDependencies) => {
  return Effect.fn('Generations.submit')(function* (ref: GenerationRef, bulk?: BulkSubmission) {
    const current = yield* dependencies.draftAccess.composition(ref.draftId);
    const existing = Option.fromNullOr(yield* dependencies.jobs.get(ref));

    if (Option.isSome(existing)) {
      const generation = yield* domain(() => {
        return requireSingleGeneration(existing.value);
      });

      return generation.toJSON();
    }

    const prepared = yield* prepareSubmission(dependencies, { bulk, composition: bulk?.composition ?? current, ref });

    // A claimed paid submission is never automatically retried, including interruption.
    return yield* Effect.uninterruptibleMask((restore) => {
      return submitClaimed(dependencies, prepared, restore);
    });
  });
};

/**
 * Downloads the finished image from BFL into result storage and records where it came from.
 */
const storeResult = Effect.fn('Generations.storeResult')(function* (dependencies: GenerationDependencies, generation: Generation, sample: string | undefined) {
  const image = yield* dependencies.generator.download(sample);
  yield* dependencies.results.put(generation.ref, image);
  generation.downloaded(sample ?? '');
});

/**
 * Describes a ready generation whose image must already be stored.
 */
const storedResultDescriptor = Effect.fn('Generations.storedResultDescriptor')(function* (dependencies: GenerationDependencies, generation: Generation) {
  const asset = yield* dependencies.results.head(generation.ref);

  const storedAsset = yield* domain(() => {
    return requireStoredResult(asset);
  });

  return resultDescriptor(generation, storedAsset);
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

  return Option.map(Option.fromNullishOr(asset), (storedAsset) => {
    return resultDescriptor(generation, storedAsset);
  });
});

/**
 * Asks BFL for the generation's progress and applies it, storing the image as soon as it is ready.
 */
const observeProvider = Effect.fn('Generations.observeProvider')(function* (dependencies: GenerationDependencies, generation: Generation, { pollingUrl, timeout }: ProviderCheck) {
  const key = yield* requireBflKey(dependencies, RECONNECT_BFL);
  const observation = yield* dependencies.generator.poll(pollingUrl, key, timeout);
  generation.observe(observation);

  if (generation.isReady) {
    yield* storeResult(dependencies, generation, observation.result?.sample);
  }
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
    return requireVisibleGeneration(deleted);
  });
});

/**
 * Polls BFL for a generation without a stored result and saves the outcome, returning the stored result
 * once it is ready.
 */
const refreshFromProvider = Effect.fn('Generations.refreshFromProvider')(function* (dependencies: GenerationDependencies, generation: Generation, timeout: number) {
  const { pollingUrl } = generation;

  if (!isPresentText(pollingUrl)) {
    return generation.toJSON();
  }

  yield* observeProvider(dependencies, generation, { pollingUrl, timeout });
  yield* saveObservation(dependencies, generation);

  if (!generation.isReady) {
    return generation.toJSON();
  }

  return yield* storedResultDescriptor(dependencies, generation);
});

/**
 * Builds the operation that checks a generation once: stored results return immediately, otherwise BFL is
 * polled and the outcome saved.
 */
const pollOperation = (dependencies: GenerationDependencies) => {
  return Effect.fn('Generations.poll')(function* (ref: GenerationRef, requestedTimeout?: number) {
    const generation = yield* dependencies.generationAccess.generation(ref);
    const stored = yield* storedReadyResult(dependencies, generation);

    if (Option.isSome(stored)) {
      return stored.value;
    }

    return yield* refreshFromProvider(dependencies, generation, requestedTimeout ?? POLL_REQUEST_TIMEOUT_MS);
  });
};

/**
 * Builds the generation service from its dependencies.
 */
const make = Effect.gen(function* () {
  const dependencies = yield* loadDependencies;
  const poll = pollOperation(dependencies);

  return {
    deleteGeneration: deleteOperation(dependencies),
    generate: submitOperation(dependencies),
    history: historyOperation(dependencies),
    listGenerations: listOperation(dependencies),
    poll,
    waitForGeneration: (ref: GenerationRef, seconds = 0) => {
      return waitForGeneration(ref, seconds, { check: poll, time: dependencies.time });
    },
  };
});

/**
 * Submits, polls, lists and deletes individual generations.
 */
export class GenerationService extends Context.Service<GenerationService, Effect.Success<typeof make>>()('Studio/GenerationService') {
  static readonly layer = Layer.effect(GenerationService, make);
}
