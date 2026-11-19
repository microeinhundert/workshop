import { Array, Context, DateTime, Effect, Layer } from 'effect';

import { GENERATION_PORTS, GENERATION_SERVICES, type GenerationDependencies } from '@/features/generations/lib/generation-dependencies';
import { pollOperation } from '@/features/generations/lib/generation-observation';
import { waitForGeneration } from '@/features/generations/lib/generation-polling';
import { submitOperation } from '@/features/generations/lib/generation-submission';
import { requireGalleryCursor, requireStoredGeneration } from '@/features/generations/lib/guards';
import { domain, perCall } from '@/shared/lib/effects';
import { DomainEventSchema } from '@/shared/model/domain-events';
import { encodeGenerationRef, type GenerationRef } from '@/shared/model/identity';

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

    const generation = yield* domain(() => {
      return requireStoredGeneration(found);
    });

    const now = yield* DateTime.now;
    yield* dependencies.jobs.save(generation.delete(now));
    yield* dependencies.results.remove(ref);
    yield* dependencies.events.publish(DomainEventSchema.cases.GenerationDeleted.make({ ref }));
    const wire = yield* encodeGenerationRef(ref);

    return { ...wire, deleted: true as const, status: 'Deleted' as const };
  });
};

/**
 * Builds the generation service from its dependencies.
 */
const make = Effect.gen(function* () {
  const services = yield* GENERATION_SERVICES;

  const dependencies = Effect.map(GENERATION_PORTS, (ports): GenerationDependencies => {
    return { ...services, ...ports };
  });

  const poll = perCall(dependencies, pollOperation);

  return {
    deleteGeneration: perCall(dependencies, deleteOperation),
    generate: perCall(dependencies, submitOperation),
    history: perCall(dependencies, historyOperation),
    listGenerations: perCall(dependencies, listOperation),
    poll,
    waitForGeneration: (ref: GenerationRef, seconds = 0) => {
      return waitForGeneration(ref, seconds, poll);
    },
  };
});

/**
 * Submits, polls, lists and deletes individual generations.
 */
export class GenerationService extends Context.Service<GenerationService, Effect.Success<typeof make>>()('flux-person-compose-studio/features/generations/lib/generation-service/GenerationService') {
  static readonly layer = Layer.effect(GenerationService, make);
}
