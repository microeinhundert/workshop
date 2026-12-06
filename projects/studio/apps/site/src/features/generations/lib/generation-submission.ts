import { DateTime, Effect, Function, Option, Predicate, type Redacted, Result } from 'effect';

import type { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import type { DraftService } from '#src/features/drafts/lib/draft-service.ts';
import type { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import type { Composition } from '#src/features/drafts/model/composition.ts';
import type { GenerationInput } from '#src/features/drafts/model/generation-input.ts';
import { MAX_VERIFICATION_RETRIES } from '#src/features/drafts/model/generation-mode.ts';
import { claimDraft, loadClaimableDraft } from '#src/features/generations/lib/draft-claim.ts';
import { claimIn, type MemberClaim, type MemberRecord } from '#src/features/generations/lib/member-claim.ts';
import { maskedSubmission } from '#src/features/generations/lib/scene-face-masking.ts';
import { prepareSubmission } from '#src/features/generations/lib/submission-preparation.ts';
import { CorrectionBudgets } from '#src/features/generations/model/correction-budget-repository.ts';
import { type GenerationEvents, GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import { requireGeneration, requireVisibleGeneration } from '#src/features/generations/model/generation-guards.ts';
import { isSingleGeneration, requireSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import type { GroupMemberships } from '#src/features/generations/model/group-membership-repository.ts';
import { requireUnreservedRequestId } from '#src/features/generations/model/group-request.ts';
import type { Generator, SubmissionInput } from '#src/features/generations/model/image-generator.ts';
import { SAVE_OUTCOME } from '#src/features/generations/model/save-outcome.ts';
import type { SceneFaceMask } from '#src/features/generations/model/scene-face-mask.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { ignoreLogged } from '#src/shared/lib/logged-failures.ts';
import { type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { CorrectionBudgetSpentError, type StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * The collaborators a submission uses: draft access and references for its input, the provider it pays, and domain
 * events to announce it.
 */
export interface SubmissionServices {
  readonly draft: (typeof DraftService)['Service'];
  readonly draftAccess: (typeof DraftAccess)['Service'];
  readonly events: (typeof GenerationEvents)['Service'];
  readonly faceMask: SceneFaceMask['Service'];
  readonly generator: (typeof Generator)['Service'];
}

/**
 * Group context for a member submission: the composition it is generated from and how it joins its group, found
 * before its record is claimed and written together with the claim.
 */
export interface MemberSubmission {
  readonly composition: Composition;
  readonly join: Effect.Effect<MemberClaim, StudioFailure, Compositions | Generations | GroupMemberships>;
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
 * A submission ready to be claimed and paid for: what BFL is sent, the key it is paid with and the input the record
 * keeps.
 */
interface PreparedSubmission {
  readonly input: GenerationInput;
  readonly key: Redacted.Redacted;
  readonly submission: SubmissionInput;
}

/**
 * Fails for an individual submission whose request ID is reserved or whose draft another request stands on; a group
 * member's draft was claimed by its group.
 */
const loadClaim = Effect.fn('Generations.loadClaim')(function* ({ composition, member, ref }: SubmissionRequest) {
  if (Predicate.isNotUndefined(member)) {
    return;
  }

  yield* domain(() => {
    return requireUnreservedRequestId(ref);
  });
  yield* loadClaimableDraft(composition, ref);
});

/**
 * Makes every check a submission needs and builds what it sends, with the scene face masked, before anything is
 * claimed or moved.
 */
const prepare = Effect.fn('Generations.prepare')(function* (services: SubmissionServices, request: SubmissionRequest) {
  yield* loadClaim(request);
  const { images, input, key } = yield* prepareSubmission(services.draft, request.composition);
  const sent = yield* maskedSubmission(services.faceMask, images, input.layout);

  return {
    input: input.snapshot,
    key,
    submission: {
      boundingBoxes: input.layout.boundingBoxes,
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

  const correctionBudgets = yield* CorrectionBudgets;

  const isReserved = yield* correctionBudgets.reserve({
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
  const correctionBudgets = yield* CorrectionBudgets;

  yield* correctionBudgets.release(ref).pipe(ignoreLogged(Effect.logWarning('correction_slot_unreleased')));
});

/**
 * Takes the draft of an individual submission, giving back its verification slot when the draft refuses it.
 */
const takeDraft = Effect.fn('Generations.takeDraft')(function* ({ member, ref }: SubmissionRequest) {
  if (Predicate.isNotUndefined(member)) {
    return;
  }

  yield* claimDraft(ref, true).pipe(Effect.tapError(Function.constant(releaseCorrection(ref))));
});

/**
 * Takes what the submission needs before its record: the draft for an individual generation, its way into its group
 * for a member. Returns how its record is claimed.
 */
const claimFor = Effect.fn('Generations.claimFor')(function* (request: SubmissionRequest) {
  yield* takeDraft(request);

  if (Predicate.isUndefined(request.member)) {
    return claimIn(undefined);
  }

  return yield* request.member.join;
});

/**
 * The record a prepared submission claims, for the group membership it is claimed with.
 */
const recordOf = (ref: GenerationRef, { input, submission }: PreparedSubmission, now: DateTime.Utc): MemberRecord => {
  return (membership) => {
    return Generation.start({
      input,
      membership,
      now,
      ref,
      submittedPrompt: submission.prompt,
    });
  };
};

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
 * Fails unless the group is still visible.
 */
const loadLiveGroup = Effect.fn('Generations.loadLiveGroup')(function* (ref: GenerationRef) {
  const generations = yield* Generations;
  const group = yield* generations.get(ref);

  yield* domain(() => {
    return Result.flatMap(requireGeneration(group), requireVisibleGeneration);
  });
});

/**
 * Turns the claim of a member whose group was deleted around it into a tombstone, so it is never submitted.
 */
const discardClaim = Effect.fn('Generations.discardClaim')(function* (generation: Generation) {
  const generations = yield* Generations;
  const now = yield* DateTime.now;
  yield* generations.save(generation.delete(now));
});

/**
 * Re-checks that a claimed member's group still stands before it is paid for; if the group was deleted meanwhile, the
 * claim becomes a tombstone and nothing is submitted.
 */
const loadStandingGroup = Effect.fn('Generations.loadStandingGroup')(function* (generation: Generation) {
  if (Predicate.isUndefined(generation.groupId)) {
    return;
  }

  const group = GenerationRefSchema.make({
    draftId: generation.draftId,
    requestId: generation.groupId,
  });

  yield* loadLiveGroup(group).pipe(
    Effect.tapErrorTag('NotFoundError', () => {
      return discardClaim(generation).pipe(ignoreLogged(Effect.logWarning('deleted_group_member_untombstoned')));
    }),
  );
});

/**
 * The generation another submission claimed first under the request ID.
 */
const claimedFirst = Effect.fn('Generations.claimedFirst')(function* (generation: Generation) {
  const generations = yield* Generations;
  const stored = yield* generations.get(generation.ref);

  return Option.getOrElse(Option.filter(stored, isSingleGeneration), Function.constant(generation));
});

/**
 * Claims a prepared submission, pays for it and records the outcome. A request ID that another submission claimed
 * first returns that generation. An interruption takes effect before the record is claimed or at the provider call:
 * one that arrives while the record is claimed stops the call before it is sent and still records the outcome as
 * unknown, so a claimed record always gets its outcome and a repeat never pays twice.
 */
const submitPrepared = Effect.fn('Generations.submitPrepared')(function* (services: SubmissionServices, request: SubmissionRequest, prepared: PreparedSubmission) {
  return yield* Effect.uninterruptibleMask(
    Effect.fnUntraced(function* (restore) {
      const claim = yield* claimFor(request);
      // A request interrupted meanwhile ends here: past the record claim it would count as paid with an unknown outcome.
      yield* restore(Effect.void);
      const now = yield* DateTime.now;
      const { generation, isClaimed } = yield* claim(recordOf(request.ref, prepared, now));

      if (!isClaimed) {
        return yield* claimedFirst(generation);
      }

      yield* loadStandingGroup(generation);

      const outcome = yield* restore(services.generator.submit(prepared.submission, prepared.key)).pipe(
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
    }),
  );
});

/**
 * Submits one generation under its request ID, returning the stored record when that ID was submitted before.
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

  return yield* submitPrepared(services, request, prepared);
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
