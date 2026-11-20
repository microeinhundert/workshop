import { Context, type Duration, Effect, Layer } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import { deleteGroupOperation, deleteOperation } from '@/features/generations/lib/generation-deletion';
import { historyOperation } from '@/features/generations/lib/generation-history';
import { list } from '@/features/generations/lib/generation-listing';
import { observeOperation } from '@/features/generations/lib/generation-observation';
import { submitOperations } from '@/features/generations/lib/generation-submission';
import { waitForGeneration } from '@/features/generations/lib/generation-wait';
import { groupProgressOperation, groupStatusOperation, pollGroupOperation } from '@/features/generations/lib/group-polling';
import { refreshGroupOf } from '@/features/generations/lib/group-records';
import { submitGroupOperation } from '@/features/generations/lib/group-submission';
import { StoredResult } from '@/features/generations/lib/stored-result';
import { GenerationEvents } from '@/features/generations/model/generation-events';
import { Generator } from '@/features/generations/model/image-generator';
import type { GenerationRef } from '@/shared/model/identifiers';

/**
 * Resolves the module's collaborators once, when the module is built, and builds the steps several operations share:
 * the record steps, the check of one generation and the submissions.
 */
const STEPS = Effect.gen(function* () {
  const records = { draftAccess: yield* DraftAccess, events: yield* GenerationEvents };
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
 * Builds the operations on an individual generation or group member. Polling and waiting refresh the member's group
 * once they are done, so the group's listing follows its members.
 */
const generationOperations = (steps: Steps) => {
  return {
    delete: deleteOperation(steps.records),
    history: historyOperation(steps.records.draftAccess),
    list,
    poll: Effect.fn('Generations.poll')(function* (ref: GenerationRef, timeout?: Duration.Duration) {
      const state = yield* steps.observe(ref, timeout);
      yield* refreshGroupOf(steps.records, ref);

      return state;
    }),
    submit: steps.submission.submit,
    wait: Effect.fn('Generations.wait')(function* (ref: GenerationRef, seconds: number) {
      const response = yield* waitForGeneration(ref, seconds, steps.observe);
      yield* refreshGroupOf(steps.records, ref);

      return response;
    }),
  };
};

/**
 * Builds the operations on a whole group. Following a group's progress repeats its poll, so the module alone decides
 * when, from which member and until when a group is polled.
 */
const groupOperations = (steps: Steps) => {
  const pollGroup = pollGroupOperation(steps.records, steps.observe);

  return {
    deleteGroup: deleteGroupOperation(steps.records),
    groupProgress: groupProgressOperation(pollGroup),
    groupStatus: groupStatusOperation(steps.records.draftAccess),
    pollGroup,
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
 * reference, and follows a group's progress as a stream. It keeps a group's saved summary current whenever one of its
 * members changes, so callers never maintain group projections themselves. The signed-in user's repositories come from each call's context.
 */
export class GenerationService extends Context.Service<GenerationService, Effect.Success<typeof make>>()('flux-person-compose-studio/features/generations/lib/generation-service/GenerationService') {
  static readonly layerNoDeps = Layer.effect(GenerationService, make);
}
