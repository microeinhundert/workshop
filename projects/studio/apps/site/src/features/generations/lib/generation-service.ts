import { Context, type Duration, Effect, Layer, Struct } from 'effect';
import { Digest, SecureRandom } from 'effect/crypto';

import { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { DraftService } from '#src/features/drafts/lib/draft-service.ts';
import { deleteDraftOperation } from '#src/features/generations/lib/draft-deletion.ts';
import { deleteGroupOperation, deleteOperation } from '#src/features/generations/lib/generation-deletion.ts';
import { favoriteOperations } from '#src/features/generations/lib/generation-favorites.ts';
import { historyOperation } from '#src/features/generations/lib/generation-history.ts';
import { listingOperations } from '#src/features/generations/lib/generation-listing.ts';
import { type ObservationServices, observeOperation } from '#src/features/generations/lib/generation-observation.ts';
import { generationProgressOperation } from '#src/features/generations/lib/generation-progress.ts';
import { repeatOperation } from '#src/features/generations/lib/generation-repeat.ts';
import { submitOperations } from '#src/features/generations/lib/generation-submission.ts';
import { waitForGeneration } from '#src/features/generations/lib/generation-wait.ts';
import { groupProgressOperation, groupStatusOperation, pollGroupOperation } from '#src/features/generations/lib/group-polling.ts';
import { keepingGroupOf } from '#src/features/generations/lib/group-records.ts';
import { groupRequestOperations } from '#src/features/generations/lib/group-submission.ts';
import { StoredResult } from '#src/features/generations/lib/stored-result.ts';
import { GenerationEvents } from '#src/features/generations/model/generation-events.ts';
import type { PollRequestSchema } from '#src/features/generations/model/generation-views.ts';
import { Generator } from '#src/features/generations/model/image-generator.ts';
import { preparingOnce, PreviewPreparation } from '#src/features/generations/model/preview-preparation.ts';
import { SceneFaceMask } from '#src/features/generations/model/scene-face-mask.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * The checks of a generation: one that prepares the previews of the result it finds stored, and, built fresh for
 * each group poll, one that prepares them for only the first member the poll finds finished.
 */
const observations = (observation: ObservationServices) => {
  return {
    observe: observeOperation(observation),
    observeForGroupPoll: () => {
      return observeOperation({
        ...observation,
        previews: preparingOnce(observation.previews),
      });
    },
  };
};

/**
 * Resolves the module's collaborators once, when the module is built, and builds the steps several operations share:
 * the record steps, the check of one generation and the submissions.
 */
const STEPS = Effect.gen(function* () {
  const records = {
    draftAccess: yield* DraftAccess,
    events: yield* GenerationEvents,
  };

  const draft = yield* DraftService;
  const sceneFaceMask = yield* SceneFaceMask;
  const generator = yield* Generator;

  const observation = {
    events: records.events,
    generator,
    previews: yield* PreviewPreparation,
    storedResult: yield* StoredResult,
  };

  return {
    digest: yield* Digest.Digest,
    draft,
    ...observations(observation),
    random: yield* SecureRandom.SecureRandom,
    records,
    submission: submitOperations({
      ...records,
      draft,
      faceMask: sceneFaceMask,
      generator,
    }),
  };
});

/**
 * The steps the module's operations share.
 */
type Steps = Effect.Success<typeof STEPS>;

/**
 * Builds the checks of an individual generation or group member. Polling and waiting refresh the member's group once
 * they are done, so the group's listing follows its members; following a generation repeats a wait without delay.
 */
const checkOperations = (steps: Steps) => {
  /**
   * Waits for the requested generation within the request's seconds, then refreshes its group.
   */
  const wait = Effect.fn('Generations.wait')(function* (request: typeof PollRequestSchema.Type) {
    return yield* waitForGeneration(request, request.waitSeconds, steps.observe).pipe(keepingGroupOf(steps.records, request));
  });

  return {
    generationProgress: generationProgressOperation((ref) => {
      return wait({
        ...ref,
        waitSeconds: 0,
      });
    }),
    poll: Effect.fn('Generations.poll')(function* (ref: GenerationRef, timeout?: Duration.Duration) {
      return yield* steps.observe(ref, timeout).pipe(keepingGroupOf(steps.records, ref));
    }),
    wait,
  };
};

/**
 * Builds the operations on an individual generation or group member, its checks, favorite and repeat included.
 */
const generationOperations = (steps: Steps) => {
  return {
    ...checkOperations(steps),
    ...favoriteOperations(steps.records),
    ...listingOperations,
    delete: deleteOperation(steps.records),
    deleteDraft: deleteDraftOperation(),
    history: historyOperation(steps.records.draftAccess),
    repeat: repeatOperation({
      ...steps.records,
      random: steps.random,
      submitMember: steps.submission.submitMember,
    }),
    submit: steps.submission.submit,
  };
};

/**
 * Builds the operations on a whole group. Following a group's progress repeats its poll, so the module alone decides
 * when, from which member and until when a group is polled.
 */
const groupOperations = (steps: Steps) => {
  const pollGroup = pollGroupOperation(steps.records, steps.observeForGroupPoll);

  return {
    ...groupRequestOperations({
      ...steps.records,
      digest: steps.digest,
      draft: steps.draft,
      submitMember: steps.submission.submitMember,
    }),
    deleteGroup: deleteGroupOperation(steps.records),
    groupProgress: groupProgressOperation(pollGroup),
    groupStatus: groupStatusOperation(steps.records.draftAccess),
    pollGroup,
  };
};

/**
 * Builds the generations module from its collaborators.
 */
const make = Effect.gen(function* () {
  const steps = yield* STEPS;

  return Struct.assign(generationOperations(steps), groupOperations(steps));
});

/**
 * The generations module: submits, repeats, polls, waits for, lists, favorites and deletes generations and generation
 * groups, addressed by reference, adds images to a group, and follows a generation's or a group's progress as a
 * stream. It keeps a group's saved summary current whenever one of its members changes, so callers never maintain
 * group projections themselves. The signed-in user's repositories come from each call's context.
 */
export class GenerationService extends Context.Service<GenerationService>()('@microeinhundert/studio-site/features/generations/lib/generation-service/GenerationService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
