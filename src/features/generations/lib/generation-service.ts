import { Context, Effect, Layer, Result } from 'effect';

import { requireBflConnection } from '@/features/connections/lib/guards';
import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import type { Composition } from '@/features/drafts/model/composition';
import { Compositions } from '@/features/drafts/model/ports';
import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { waitForGeneration } from '@/features/generations/lib/generation-polling';
import { requireGeneration, requireVisibleGeneration, requireGalleryCursor, requireStoredResult } from '@/features/generations/lib/guards';
import { resultDescriptor } from '@/features/generations/lib/result-descriptor';
import { requireGenerationKind, requireSubmissionScope } from '@/features/generations/model/bulk-generation';
import { Generation } from '@/features/generations/model/generation';
import { POLL_REQUEST_TIMEOUT_MS } from '@/features/generations/model/polling-policy';
import { Generations } from '@/features/generations/model/ports';
import { domain } from '@/shared/lib/effects';
import { GenerationRef } from '@/shared/model/identity';
import { Results, Credentials, Generator, Time } from '@/shared/model/ports';

const make = Effect.gen(function* () {
  const compositions = yield* Compositions,
    jobs = yield* Generations,
    results = yield* Results,
    credentials = yield* Credentials;
  const generator = yield* Generator,
    time = yield* Time,
    drafts = yield* DraftService,
    draftAccess = yield* DraftAccess,
    generationAccess = yield* GenerationAccess;
  const history = Effect.fn('Generations.history')(function* (id: string, cursor?: string) {
    const composition = yield* draftAccess.composition(id),
      page = yield* jobs.list(id, cursor);
    return {
      draft_id: id,
      parent: composition.parent,
      generations: page.items.map((value) => value.summary()),
      next_cursor: page.cursor,
    };
  });
  const listGenerations = Effect.fn('Generations.list')(function* (cursor?: string) {
    yield* domain(() => requireGalleryCursor(cursor));
    const page = yield* jobs.listAll(cursor);
    return {
      generations: page.items.map((value) => value.gallerySummary()),
      next_cursor: page.cursor,
    };
  });
  const deleteGeneration = Effect.fn('Generations.delete')(function* (ref: GenerationRef) {
    yield* draftAccess.composition(ref.draftId);
    const found = yield* jobs.get(ref),
      now = yield* time.timestamp;
    const generation = yield* domain(() => {
      return Result.gen(function* () {
        const value = yield* requireGeneration(found);
        const item = yield* requireGenerationKind(value, false);
        item.delete(now);
        return item;
      });
    });
    yield* jobs.save(generation);
    yield* results.remove(ref);
    return { ...ref.toJSON(), status: 'Deleted', deleted: true };
  });
  const generate = Effect.fn('Generations.submit')(function* (ref: GenerationRef, bulk?: { composition: Composition; id: string; index: number }) {
    const current = yield* draftAccess.composition(ref.draftId),
      composition = bulk?.composition || current;
    const existing = yield* jobs.get(ref);
    if (existing) return yield* domain(() => requireGenerationKind(existing, false).pipe(Result.map((value) => value.toJSON())));
    yield* domain(() => requireSubmissionScope(ref, !!bulk));
    const input = yield* domain(() => composition.generationInput());
    const images = yield* drafts.loadReferences(composition.references),
      foundKey = yield* credentials.get();
    const key = yield* domain(() => requireBflConnection(foundKey, 'Connect BFL on the private setup page first'));
    const now = yield* time.timestamp;
    const generation = yield* domain(() => Generation.start(ref, input.snapshot, now, input.prompt, bulk));
    // A claimed paid submission is never automatically retried, including interruption.
    return yield* Effect.uninterruptibleMask((restore) =>
      Effect.gen(function* () {
        if (!(yield* jobs.claim(generation))) return (yield* jobs.get(ref))?.toJSON() || generation.toJSON();
        if (bulk) {
          const parent = yield* jobs.get(new GenerationRef(ref.draftId, bulk.id));
          yield* domain(() => requireGeneration(parent).pipe(Result.flatMap(requireVisibleGeneration)));
        }
        yield* restore(generator.submit({ prompt: input.prompt, images, resolution: input.snapshot.resolution }, key)).pipe(
          Effect.matchCause({
            onSuccess: (value) => {
              generation.submitted(value);
            },
            onFailure: () => {
              generation.uncertain();
            },
          }),
        );
        if ((yield* jobs.save(generation)) === false) {
          const saved = yield* jobs.get(ref);
          return (yield* domain(() => requireGeneration(saved))).toJSON();
        }
        if (!bulk) {
          yield* compositions.markSubmitted(ref.draftId, ref.requestId, yield* time.timestamp);
        }
        return generation.toJSON();
      }),
    );
  });
  const poll = Effect.fn('Generations.poll')(function* (ref: GenerationRef, timeout = POLL_REQUEST_TIMEOUT_MS) {
    const generation = yield* generationAccess.generation(ref);
    if (generation.ready) {
      const asset = yield* results.head(ref);
      if (asset) return resultDescriptor(generation, asset);
    }
    if (!generation.pollingUrl) return generation.toJSON();
    const foundKey = yield* credentials.get();
    const key = yield* domain(() => requireBflConnection(foundKey, 'Reconnect BFL to resume'));
    const observation = yield* generator.poll(generation.pollingUrl, key, timeout);
    generation.observe(observation);
    if (generation.ready) {
      const image = yield* generator.download(observation.result?.sample);
      yield* results.put(ref, image);
      generation.downloaded(observation.result!.sample!);
    }
    if ((yield* jobs.save(generation)) === false) {
      yield* results.remove(ref);
      const deleted = yield* jobs.get(ref);
      yield* domain(() => requireVisibleGeneration(deleted));
    }
    if (!generation.ready) return generation.toJSON();
    const asset = yield* results.head(ref);
    return resultDescriptor(generation, yield* domain(() => requireStoredResult(asset)));
  });
  return {
    history,
    listGenerations,
    deleteGeneration,
    generate,
    poll,
    waitForGeneration: (ref: GenerationRef, seconds = 0) => waitForGeneration(ref, seconds, time, poll),
  };
});
export class GenerationService extends Context.Service<GenerationService, Effect.Success<typeof make>>()('Studio/GenerationService') {
  static readonly layer = Layer.effect(GenerationService, make);
}
