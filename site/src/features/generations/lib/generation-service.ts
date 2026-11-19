import { Array, Context, type Duration, Effect, Layer } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import { groupStatusOperation, pollGroupOperation } from '@/features/generations/lib/bulk-polling';
import { refreshGroupOf } from '@/features/generations/lib/bulk-records';
import { submitGroupOperation } from '@/features/generations/lib/bulk-submission';
import { deleteGroupOperation, deleteOperation } from '@/features/generations/lib/generation-deletion';
import { observeOperation } from '@/features/generations/lib/generation-observation';
import { waitForGeneration } from '@/features/generations/lib/generation-polling';
import { submitOperations } from '@/features/generations/lib/generation-submission';
import { requireGalleryCursor } from '@/features/generations/lib/guards';
import { StoredResult } from '@/features/generations/lib/stored-result';
import { Generations } from '@/features/generations/model/ports';
import { domain } from '@/shared/lib/effects';
import { DomainEvents } from '@/shared/model/domain-events';
import type { GenerationRef } from '@/shared/model/identity';
import { Generator } from '@/shared/model/ports';

/**
 * Resolves the module's collaborators once, when the module is built, and builds the steps several operations share:
 * the record steps, the check of one generation and the submissions.
 */
const STEPS = Effect.gen(function* () {
  const records = { draftAccess: yield* DraftAccess, events: yield* DomainEvents };
  const drafts = yield* DraftService;
  const generator = yield* Generator;

  return {
    drafts,
    observe: observeOperation({ events: records.events, generator, storedResult: yield* StoredResult }),
    random: yield* SecureRandom.SecureRandom,
    records,
    submission: submitOperations({ ...records, drafts, generator }),
  };
});

/**
 * The steps the module's operations share.
 */
type Steps = Effect.Success<typeof STEPS>;

/**
 * Builds the operation that lists one draft's generation history, newest page first, one entry per group.
 */
const historyOperation = (steps: Steps) => {
  return Effect.fn('Generations.history')(function* (id: string, cursor?: string) {
    const composition = yield* steps.records.draftAccess.composition(id);
    const generations = yield* Generations;
    const page = yield* generations.list(id, cursor);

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
 * Lists generations across all drafts for the gallery, one entry per group.
 */
const list = Effect.fn('Generations.list')(function* (cursor?: string) {
  yield* domain(() => {
    return requireGalleryCursor(cursor);
  });
  const generations = yield* Generations;
  const page = yield* generations.listAll(cursor);

  return {
    generations: Array.map(page.items, (record) => {
      return record.gallerySummary();
    }),
    next_cursor: page.cursor,
  };
});

/**
 * Builds the operations on an individual generation or group member. Polling and waiting refresh the member's group
 * once they are done, so the group's listing follows its members.
 */
const generationOperations = (steps: Steps) => {
  return {
    delete: deleteOperation(steps.records),
    history: historyOperation(steps),
    list,
    poll: Effect.fn('Generations.poll')(function* (ref: GenerationRef, timeout?: Duration.Duration) {
      const state = yield* steps.observe(ref, timeout);
      yield* refreshGroupOf(steps.records, ref);

      return state;
    }),
    submit: steps.submission.submit,
    wait: Effect.fn('Generations.wait')(function* (ref: GenerationRef, seconds?: number) {
      const response = yield* waitForGeneration(ref, seconds ?? 0, steps.observe);
      yield* refreshGroupOf(steps.records, ref);

      return response;
    }),
  };
};

/**
 * Builds the operations on a whole group.
 */
const groupOperations = (steps: Steps) => {
  return {
    deleteGroup: deleteGroupOperation(steps.records),
    groupStatus: groupStatusOperation(steps.records.draftAccess),
    pollGroup: pollGroupOperation(steps.records, steps.observe),
    submitGroup: submitGroupOperation({ ...steps.records, drafts: steps.drafts, random: steps.random, submitMember: steps.submission.submitMember }),
  };
};

/**
 * Builds the generations module from its collaborators.
 */
const make = Effect.gen(function* () {
  const steps = yield* STEPS;

  return { ...generationOperations(steps), ...groupOperations(steps) };
});

/**
 * The generations module: submits, polls, waits for, lists and deletes generations and generation groups, addressed by
 * reference. It keeps a group's saved summary current whenever one of its members changes, so callers never maintain
 * group projections themselves. The signed-in user's repositories come from each call's context.
 */
export class GenerationService extends Context.Service<GenerationService, Effect.Success<typeof make>>()('flux-person-compose-studio/features/generations/lib/generation-service/GenerationService') {
  static readonly layer = Layer.effect(GenerationService, make);
}
