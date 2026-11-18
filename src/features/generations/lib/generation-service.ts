import { Context, Effect, Layer, Result } from 'effect';

import { requireBflConnection } from '@/features/connections/lib/guards';
import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import type { Composition } from '@/features/drafts/model/composition';
import { Compositions } from '@/features/drafts/model/ports';
import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { waitForGeneration } from '@/features/generations/lib/generation-polling';
import { requireGalleryCursor, requireGeneration, requireStoredResult, requireVisibleGeneration } from '@/features/generations/lib/guards';
import { resultDescriptor } from '@/features/generations/lib/result-descriptor';
import { requireGenerationKind, requireSubmissionScope } from '@/features/generations/model/bulk-generation';
import { Generation } from '@/features/generations/model/generation';
import { POLL_REQUEST_TIMEOUT_MS } from '@/features/generations/model/polling-policy';
import { type GenerationRecord, Generations } from '@/features/generations/model/ports';
import { isPresentText } from '@/features/generations/model/text';
import { domain } from '@/shared/lib/effects';
import { GenerationRef } from '@/shared/model/identity';
import { Credentials, Generator, Results, Time } from '@/shared/model/ports';

const CONNECT_BFL = 'Connect BFL on the private setup page first';

const RECONNECT_BFL = 'Reconnect BFL to resume';

interface BulkSubmission {
  composition: Composition;
  id: string;
  index: number;
}

const requireDeletableGeneration = (found: GenerationRecord | null, now: string) => {
  return Result.gen(function* () {
    const record = yield* requireGeneration(found);
    const generation = yield* requireGenerationKind(record, false);
    generation.delete(now);
    return generation;
  });
};

const requireVisibleParent = (parent: GenerationRecord | null) => {
  return Result.gen(function* () {
    const record = yield* requireGeneration(parent);
    return yield* requireVisibleGeneration(record);
  });
};

const make = Effect.gen(function* () {
  const compositions = yield* Compositions;
  const credentials = yield* Credentials;
  const draftAccess = yield* DraftAccess;
  const drafts = yield* DraftService;
  const generationAccess = yield* GenerationAccess;
  const generator = yield* Generator;
  const jobs = yield* Generations;
  const results = yield* Results;
  const time = yield* Time;

  const history = Effect.fn('Generations.history')(function* (id: string, cursor?: string) {
    const composition = yield* draftAccess.composition(id);
    const page = yield* jobs.list(id, cursor);
    return {
      draft_id: id,
      generations: page.items.map((record) => {
        return record.summary();
      }),
      next_cursor: page.cursor,
      parent: composition.parent,
    };
  });

  const listGenerations = Effect.fn('Generations.list')(function* (cursor?: string) {
    yield* domain(() => {
      return requireGalleryCursor(cursor);
    });
    const page = yield* jobs.listAll(cursor);
    return {
      generations: page.items.map((record) => {
        return record.gallerySummary();
      }),
      next_cursor: page.cursor,
    };
  });

  const deleteGeneration = Effect.fn('Generations.delete')(function* (ref: GenerationRef) {
    yield* draftAccess.composition(ref.draftId);
    const found = yield* jobs.get(ref);
    const now = yield* time.timestamp;
    const generation = yield* domain(() => {
      return requireDeletableGeneration(found, now);
    });
    yield* jobs.save(generation);
    yield* results.remove(ref);
    return { ...ref.toJSON(), deleted: true, status: 'Deleted' };
  });

  const recordSubmission = Effect.fn('Generations.recordSubmission')(function* (generation: Generation, bulk: BulkSubmission | undefined) {
    const { ref } = generation;
    const isSaved = yield* jobs.save(generation);
    if (!isSaved) {
      const saved = yield* jobs.get(ref);
      const record = yield* domain(() => {
        return requireGeneration(saved);
      });
      return record.toJSON();
    }
    if (bulk === undefined) {
      yield* compositions.markSubmitted(ref.draftId, ref.requestId, yield* time.timestamp);
    }
    return generation.toJSON();
  });

  const generate = Effect.fn('Generations.submit')(function* (ref: GenerationRef, bulk?: BulkSubmission) {
    const current = yield* draftAccess.composition(ref.draftId);
    const composition = bulk?.composition ?? current;
    const existing = yield* jobs.get(ref);
    if (existing !== null) {
      const generation = yield* domain(() => {
        return requireGenerationKind(existing, false);
      });
      return generation.toJSON();
    }
    yield* domain(() => {
      return requireSubmissionScope(ref, bulk !== undefined);
    });
    const input = yield* domain(() => {
      return composition.generationInput();
    });
    const images = yield* drafts.loadReferences(composition.references);
    const storedKey = yield* credentials.get();
    const key = yield* domain(() => {
      return requireBflConnection(storedKey, CONNECT_BFL);
    });
    const now = yield* time.timestamp;
    const generation = yield* domain(() => {
      return Generation.start(ref, input.snapshot, now, input.prompt, bulk);
    });
    const submission = { images, prompt: input.prompt, resolution: input.snapshot.resolution };
    // A claimed paid submission is never automatically retried, including interruption.
    return yield* Effect.uninterruptibleMask((restore) => {
      return Effect.gen(function* () {
        const isClaimed = yield* jobs.claim(generation);
        if (!isClaimed) {
          const claimed = yield* jobs.get(ref);
          return claimed?.toJSON() ?? generation.toJSON();
        }
        if (bulk !== undefined) {
          const parent = yield* jobs.get(new GenerationRef(ref.draftId, bulk.id));
          yield* domain(() => {
            return requireVisibleParent(parent);
          });
        }
        yield* restore(generator.submit(submission, key)).pipe(
          Effect.matchCause({
            onFailure: () => {
              generation.uncertain();
            },
            onSuccess: (result) => {
              generation.submitted(result);
            },
          }),
        );
        return yield* recordSubmission(generation, bulk);
      });
    });
  });

  const storeResult = Effect.fn('Generations.storeResult')(function* (generation: Generation, sample: string | undefined) {
    const image = yield* generator.download(sample);
    yield* results.put(generation.ref, image);
    generation.downloaded(sample ?? '');
  });

  const storedResultDescriptor = Effect.fn('Generations.storedResultDescriptor')(function* (generation: Generation) {
    const asset = yield* results.head(generation.ref);
    const storedAsset = yield* domain(() => {
      return requireStoredResult(asset);
    });
    return resultDescriptor(generation, storedAsset);
  });

  const poll = Effect.fn('Generations.poll')(function* (ref: GenerationRef, requestedTimeout?: number) {
    const generation = yield* generationAccess.generation(ref);
    if (generation.ready) {
      const asset = yield* results.head(ref);
      if (asset !== null) {
        return resultDescriptor(generation, asset);
      }
    }
    const { pollingUrl } = generation;
    if (!isPresentText(pollingUrl)) {
      return generation.toJSON();
    }
    const storedKey = yield* credentials.get();
    const key = yield* domain(() => {
      return requireBflConnection(storedKey, RECONNECT_BFL);
    });
    const observation = yield* generator.poll(pollingUrl, key, requestedTimeout ?? POLL_REQUEST_TIMEOUT_MS);
    generation.observe(observation);
    if (generation.ready) {
      yield* storeResult(generation, observation.result?.sample);
    }
    const isSaved = yield* jobs.save(generation);
    if (!isSaved) {
      yield* results.remove(ref);
      const deleted = yield* jobs.get(ref);
      yield* domain(() => {
        return requireVisibleGeneration(deleted);
      });
    }
    if (!generation.ready) {
      return generation.toJSON();
    }
    return yield* storedResultDescriptor(generation);
  });

  return {
    deleteGeneration,
    generate,
    history,
    listGenerations,
    poll,
    waitForGeneration: (ref: GenerationRef, seconds = 0) => {
      return waitForGeneration(ref, seconds, time, poll);
    },
  };
});

/** Submits, polls, lists and deletes individual generations. */
export class GenerationService extends Context.Service<GenerationService, Effect.Success<typeof make>>()('Studio/GenerationService') {
  static readonly layer = Layer.effect(GenerationService, make);
}
