import { DateTime, Effect, Function, Option, Predicate, type Redacted, Result } from 'effect';

import type { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import type { DraftService } from '#src/features/drafts/lib/draft-service.ts';
import { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import type { Composition } from '#src/features/drafts/model/composition.ts';
import { MAX_VERIFICATION_RETRIES } from '#src/features/drafts/model/generation-mode.ts';
import { requireUnclaimed, type SubmissionClaim } from '#src/features/drafts/model/submission-claim.ts';
import { submissionClaim } from '#src/features/generations/lib/draft-claim.ts';
import { maskedSubmission } from '#src/features/generations/lib/scene-face-masking.ts';
import { prepareSubmission } from '#src/features/generations/lib/submission-preparation.ts';
import { CorrectionBudgets } from '#src/features/generations/model/correction-budget-repository.ts';
import { type GenerationEvents, GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import { requireGeneration, requireVisibleGeneration } from '#src/features/generations/model/generation-guards.ts';
import { isSingleGeneration, requireSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import type { GroupMembership } from '#src/features/generations/model/group-membership.ts';
import { requireUnreservedRequestId } from '#src/features/generations/model/group-request.ts';
import type { Generator, SubmissionInput } from '#src/features/generations/model/image-generator.ts';
import { SAVE_OUTCOME } from '#src/features/generations/model/save-outcome.ts';
import type { SceneFaceMask } from '#src/features/generations/model/scene-face-mask.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { CorrectionBudgetSpentError } from '#src/shared/model/studio-failures.ts';

/**
 * The collaborators a submission uses: draft access and references for its input, the provider it pays, and domain
 * events to announce it.
 */
export interface SubmissionServices {
  readonly draftAccess: (typeof DraftAccess)['Service'];
  readonly drafts: (typeof DraftService)['Service'];
  readonly events: (typeof GenerationEvents)['Service'];
  readonly faceMask: SceneFaceMask['Service'];
  readonly generator: (typeof Generator)['Service'];
}

/**
 * Group context for a member submission: the composition it is generated from and where it joins its group.
 */
export interface MemberSubmission {
  readonly composition: Composition;
  readonly membership: GroupMembership;
}

/**
 * Shown when an automatic correction would exceed the verification budget of the output it corrects.
 */
const BUDGET_SPENT = `This composition already used its ${MAX_VERIFICATION_RETRIES} paid verification corrections; deliver the best inspected version`;

/**
 * A generation to submit: its reference, the composition it renders and, for a group member, its group context.
 */
interface SubmissionRequest {
  readonly composition: Composition;
  readonly member: MemberSubmission | undefined;
  readonly ref: GenerationRef;
}

/**
 * A validated generation ready to be claimed and sent to BFL.
 */
interface PreparedSubmission {
  readonly claim: Option.Option<SubmissionClaim>;
  readonly generation: Generation;
  readonly key: Redacted.Redacted;
  readonly member: MemberSubmission | undefined;
  readonly submission: SubmissionInput;
}

/**
 * Restores the caller's interruptibility for one effect inside an uninterruptible region.
 */
type Restore = <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => Effect.Effect<Success, Failure, Requirements>;

/**
 * The claim an individual request lays on its draft, checked before anything is prepared: the request may not use an
 * ID reserved for group members, and its draft must be free for it. A group member lays none.
 */
const requireClaim = Effect.fn('Generations.requireClaim')(function* ({ composition, member, ref }: SubmissionRequest) {
  if (Predicate.isNotUndefined(member)) {
    return Option.none<SubmissionClaim>();
  }

  const claim = yield* submissionClaim(composition, ref);

  yield* domain(() => {
    return Result.andThen(requireUnreservedRequestId(ref), requireUnclaimed(composition, claim));
  });

  return Option.some(claim);
});

/**
 * Validates a new submission, blurs the replaced face in its scene when the layout records it and creates its
 * generation record.
 */
const prepare = Effect.fn('Generations.prepare')(function* (services: SubmissionServices, request: SubmissionRequest) {
  const { composition, member, ref } = request;
  const claim = yield* requireClaim(request);
  const { images, input, key } = yield* prepareSubmission(services.drafts, composition);
  const sent = yield* maskedSubmission(services.faceMask, images, input.layout);
  const now = yield* DateTime.now;

  const generation = Generation.start({
    input: input.snapshot,
    membership: member?.membership,
    now,
    ref,
    submittedPrompt: sent.prompt,
  });

  return {
    claim,
    generation,
    key,
    member,
    submission: {
      images: sent.images,
      prompt: sent.prompt,
      resolution: input.snapshot.resolution,
    },
  };
});

/**
 * Fails when an automatic correction found no free slot in the verification budget of the output it corrects.
 */
const requireReserved = (isReserved: boolean): Result.Result<void, CorrectionBudgetSpentError> => {
  if (!isReserved) {
    return Result.fail(
      CorrectionBudgetSpentError.make({
        message: BUDGET_SPENT,
      }),
    );
  }

  return Result.void;
};

/**
 * Takes a slot of an automatic correction's verification budget before it is paid for, failing once the budget is
 * spent. Group members and drafts that are not corrections spend none.
 */
const reserveCorrection = Effect.fn('Generations.reserveCorrection')(function* ({ composition, member, ref }: SubmissionRequest) {
  if (Predicate.isNotUndefined(member) || Option.isNone(composition.correction)) {
    return;
  }

  const budgets = yield* CorrectionBudgets;

  const isReserved = yield* budgets.reserve({
    ref,
    root: composition.correction.value.root,
  });

  yield* domain(() => {
    return requireReserved(isReserved);
  });
});

/**
 * Gives back the verification budget slot of a request whose draft refused it, so a correction that was never
 * submitted spends none; a request that holds no slot gives none back. A slot that cannot be given back is logged.
 */
const releaseCorrection = Effect.fn('Generations.releaseCorrection')(function* (ref: GenerationRef) {
  const budgets = yield* CorrectionBudgets;

  yield* Effect.ignore(budgets.release(ref), {
    log: 'Warn',
    message: 'A verification budget slot could not be released',
  });
});

/**
 * Claims an individual generation's draft for the request before the generation itself is claimed, so the draft names
 * the request from then on, no other request can be submitted from it, and a failed claim leaves nothing behind: no
 * record, and no verification budget slot.
 */
const claimDraft = Effect.fn('Generations.claimDraft')(function* (ref: GenerationRef, claim: Option.Option<SubmissionClaim>) {
  if (Option.isNone(claim)) {
    return;
  }

  const compositions = yield* Compositions;
  const now = yield* DateTime.now;
  yield* compositions.claimSubmission(ref.draftId, claim.value, now).pipe(Effect.tapError(Function.constant(releaseCorrection(ref))));
});

/**
 * Saves the submitted generation and announces it, or returns the tombstone when the generation was deleted while it
 * was being submitted.
 */
const recordSubmission = Effect.fn('Generations.recordSubmission')(function* (events: SubmissionServices['events'], generation: Generation) {
  const { ref } = generation;
  const generations = yield* Generations;
  const outcome = yield* generations.save(generation);

  if (SAVE_OUTCOME.$is('Deleted')(outcome)) {
    return yield* domain(() => {
      return requireSingleGeneration(outcome.tombstone);
    });
  }

  yield* events.publish(
    GenerationEventSchema.cases.GenerationSubmitted.make({
      ref,
      status: generation.status,
    }),
  );

  return generation;
});

/**
 * Fails when a member's group was deleted after the member was claimed, so no paid submission is sent for a removed
 * group.
 */
const requireLiveGroup = Effect.fn('Generations.requireLiveGroup')(function* (ref: GenerationRef, member: MemberSubmission) {
  const generations = yield* Generations;

  const group = yield* generations.get(
    GenerationRefSchema.make({
      draftId: ref.draftId,
      requestId: member.membership.groupId,
    }),
  );

  yield* domain(() => {
    return Result.flatMap(requireGeneration(group), requireVisibleGeneration);
  });
});

/**
 * Tombstones a claimed generation that will never be submitted, so it does not stay listed as submitting.
 */
const discardClaim = Effect.fn('Generations.discardClaim')(function* (generation: Generation) {
  const generations = yield* Generations;
  const now = yield* DateTime.now;
  yield* generations.save(generation.delete(now));
});

/**
 * Fails a claimed member whose group was deleted before it was paid for, and tombstones it so it does not stay listed
 * as submitting; an individual generation has no group to lose.
 */
const requireStandingGroup = Effect.fn('Generations.requireStandingGroup')(function* (generation: Generation, member: MemberSubmission | undefined) {
  if (Predicate.isUndefined(member)) {
    return;
  }

  yield* requireLiveGroup(generation.ref, member).pipe(
    Effect.tapErrorTag('NotFoundError', () => {
      return Effect.ignore(discardClaim(generation), {
        log: 'Warn',
        message: 'A member of a deleted group could not be tombstoned',
      });
    }),
  );
});

/**
 * Claims the generation and submits it to BFL. An individual generation claims its draft first, so a draft another
 * standing request holds refuses it before any record exists. Only the BFL call is interruptible; any submission
 * failure marks the outcome uncertain instead of retrying, because a retry could be charged twice. A lost claim
 * returns the winner's record, and a member whose group was deleted before it was paid for is tombstoned.
 */
const submitClaimed = Effect.fn('Generations.submitClaimed')(function* (services: SubmissionServices, { claim, generation, key, member, submission }: PreparedSubmission, restore: Restore) {
  yield* claimDraft(generation.ref, claim);
  const generations = yield* Generations;
  const isClaimed = yield* generations.claim(generation);

  if (!isClaimed) {
    const stored = yield* generations.get(generation.ref);

    return Option.getOrElse(Option.filter(stored, isSingleGeneration), Function.constant(generation));
  }

  yield* requireStandingGroup(generation, member);

  const outcome = yield* restore(services.generator.submit(submission, key)).pipe(
    Effect.matchCause({
      onFailure: () => {
        return generation.uncertain();
      },
      onSuccess: (result) => {
        return generation.submitted(result);
      },
    }),
  );

  return yield* recordSubmission(services.events, outcome);
});

/**
 * Submits a generation once per request ID; repeated calls return the existing record instead of paying for a second
 * submission. An automatic correction reserves its verification budget slot before it is claimed. A claimed paid
 * submission is never automatically retried, including after interruption.
 */
const submitOnce = Effect.fn('Generations.submitOnce')(function* (services: SubmissionServices, request: SubmissionRequest) {
  const generations = yield* Generations;
  const existing = yield* generations.get(request.ref);

  if (Option.isSome(existing)) {
    return yield* domain(() => {
      return requireSingleGeneration(existing.value);
    });
  }

  const prepared = yield* prepare(services, request);
  yield* reserveCorrection(request);

  return yield* Effect.uninterruptibleMask((restore) => {
    return submitClaimed(services, prepared, restore);
  });
});

/**
 * Builds the submissions: an individual generation from its draft's current composition, and a group member from the
 * composition its group request or repeat gives it.
 */
export const submitOperations = (services: SubmissionServices) => {
  return {
    submit: Effect.fn('Generations.submit')(function* (ref: GenerationRef) {
      const composition = yield* services.draftAccess.composition(ref.draftId);

      return yield* submitOnce(services, {
        composition,
        member: undefined,
        ref,
      });
    }),
    submitMember: (ref: GenerationRef, member: MemberSubmission) => {
      return submitOnce(services, {
        composition: member.composition,
        member,
        ref,
      });
    },
  };
};
