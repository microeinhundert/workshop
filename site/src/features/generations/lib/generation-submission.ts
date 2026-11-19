import { DateTime, Effect, Function, Option, Predicate, type Redacted, Result } from 'effect';

import type { Composition } from '@/features/drafts/model/composition';
import { type GenerationDependencies, requireBflKey } from '@/features/generations/lib/generation-dependencies';
import { requireGeneration, requireStoredGeneration, requireVisibleGeneration } from '@/features/generations/lib/guards';
import { requireUnreservedRequestId } from '@/features/generations/model/bulk-generation';
import { Generation } from '@/features/generations/model/generation';
import { isSingleGeneration, requireSingleGeneration } from '@/features/generations/model/generation-record';
import { domain } from '@/shared/lib/effects';
import { DomainEventSchema } from '@/shared/model/domain-events';
import { GenerationRef, type Identifier } from '@/shared/model/identity';
import type { GenerationImages } from '@/shared/model/ports';
import type { Resolution } from '@/shared/model/schemas';

/**
 * Shown when a new submission is attempted before a BFL key was saved.
 */
const CONNECT_BFL = 'Connect BFL on the private setup page first';

/**
 * Group context for a member submission: the group's composition snapshot and the member's position.
 */
export interface BulkSubmission {
  readonly composition: Composition;
  readonly id: Identifier;
  readonly index: number;
}

/**
 * A generation to validate before submission: its reference, the composition it renders and its group
 * context when it belongs to a bulk generation.
 */
interface SubmissionRequest {
  readonly bulk: BulkSubmission | undefined;
  readonly composition: Composition;
  readonly ref: GenerationRef;
}

/**
 * A validated generation ready to be claimed and sent to BFL.
 */
interface PreparedSubmission {
  readonly bulk: BulkSubmission | undefined;
  readonly generation: Generation;
  readonly key: Redacted.Redacted;
  readonly submission: { readonly images: GenerationImages; readonly prompt: string; readonly resolution: Resolution };
}

/**
 * Restores the caller's interruptibility for one effect inside an uninterruptible region.
 */
type Restore = <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => Effect.Effect<Success, Failure, Requirements>;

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

  const images = yield* dependencies.drafts.loadReferences(composition.referenceImages);
  const key = yield* requireBflKey(dependencies, CONNECT_BFL);
  const now = yield* DateTime.now;

  const generation = Generation.start({ bulk, input: input.snapshot, now, ref, submittedPrompt: input.prompt });

  const submission = { images, prompt: input.prompt, resolution: input.snapshot.resolution };

  return { bulk, generation, key, submission };
});

/**
 * Saves the submitted generation and announces it, or returns the stored record when a concurrent writer got there
 * first. Individual submissions also mark their draft as submitted.
 */
const recordSubmission = Effect.fn('Generations.recordSubmission')(function* (dependencies: GenerationDependencies, generation: Generation, bulk: BulkSubmission | undefined) {
  const { ref } = generation;
  const isSaved = yield* dependencies.jobs.save(generation);

  if (!isSaved) {
    const saved = yield* dependencies.jobs.get(ref);

    return yield* domain(() => {
      return requireStoredGeneration(saved);
    });
  }

  if (Predicate.isUndefined(bulk)) {
    const now = yield* DateTime.now;
    yield* dependencies.compositions.markSubmitted(ref.draftId, ref.requestId, now);
  }

  yield* dependencies.events.publish(DomainEventSchema.cases.GenerationSubmitted.make({ ref, status: generation.status }));

  return generation;
});

/**
 * Fails when a member's group was deleted after the member was claimed, so no paid submission is sent for
 * a removed group.
 */
const requireLiveGroup = Effect.fn('Generations.requireLiveGroup')(function* (dependencies: GenerationDependencies, ref: GenerationRef, bulk: BulkSubmission) {
  const parent = yield* dependencies.jobs.get(GenerationRef.make({ draftId: ref.draftId, requestId: bulk.id }));
  yield* domain(() => {
    return Result.flatMap(requireGeneration(parent), requireVisibleGeneration);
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
    const stored = yield* dependencies.jobs.get(generation.ref);

    return Option.getOrElse(Option.filter(stored, isSingleGeneration), Function.constant(generation));
  }

  if (Predicate.isNotUndefined(bulk)) {
    yield* requireLiveGroup(dependencies, generation.ref, bulk);
  }

  const outcome = yield* restore(dependencies.generator.submit(submission, key)).pipe(
    Effect.matchCause({
      onFailure: () => {
        return generation.uncertain();
      },
      onSuccess: (result) => {
        return generation.submitted(result);
      },
    }),
  );

  return yield* recordSubmission(dependencies, outcome, bulk);
});

/**
 * Builds the operation that submits a generation once per request ID; repeated calls return the existing
 * record instead of paying for a second submission.
 */
export const submitOperation = (dependencies: GenerationDependencies) => {
  return Effect.fn('Generations.submit')(function* (ref: GenerationRef, bulk?: BulkSubmission) {
    const current = yield* dependencies.draftAccess.composition(ref.draftId);
    const existing = yield* dependencies.jobs.get(ref);

    if (Option.isSome(existing)) {
      return yield* domain(() => {
        return requireSingleGeneration(existing.value);
      });
    }

    const prepared = yield* prepareSubmission(dependencies, { bulk, composition: bulk?.composition ?? current, ref });

    // A claimed paid submission is never automatically retried, including interruption.
    return yield* Effect.uninterruptibleMask((restore) => {
      return submitClaimed(dependencies, prepared, restore);
    });
  });
};
