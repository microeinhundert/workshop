import { Array, Cause, DateTime, Effect, ErrorReporter, Function, Option, Predicate, type Redacted, Result } from 'effect';

import type { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import type { DraftService } from '#src/features/drafts/lib/draft-service.ts';
import type { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import type { Composition } from '#src/features/drafts/model/composition.ts';
import type { GenerationInput } from '#src/features/drafts/model/generation-input.ts';
import { claimDraft, loadClaimableDraft } from '#src/features/generations/lib/draft-claim.ts';
import { claimIn, type MemberClaim, type MemberRecord } from '#src/features/generations/lib/member-claim.ts';
import { maskedSubmission } from '#src/features/generations/lib/scene-face-masking.ts';
import { prepareSubmission } from '#src/features/generations/lib/submission-preparation.ts';
import { type GenerationEvents, GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import { requireGeneration, requireVisibleGeneration } from '#src/features/generations/model/generation-guards.ts';
import { isSingleGeneration, requireSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { GroupMemberships } from '#src/features/generations/model/group-membership-repository.ts';
import { groupFull, MAX_GROUP_MEMBERS, requireUnreservedRequestId } from '#src/features/generations/model/group-request.ts';
import type { Generator, SubmissionInput } from '#src/features/generations/model/image-generator.ts';
import { SAVE_OUTCOME, storedAfter } from '#src/features/generations/model/save-outcome.ts';
import type { SceneFaceMask } from '#src/features/generations/model/scene-face-mask.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { ignoreLogged } from '#src/shared/lib/logged-failures.ts';
import { type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { StorageConflictError, type StudioFailure } from '#src/shared/model/studio-failures.ts';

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
  const { images, input, key } = yield* prepareSubmission(services.draft, request.composition, Predicate.isUndefined(request.member) ? 'draft' : 'snapshot');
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
 * Takes what the submission needs before its record: the draft for an individual generation, its way into its group
 * for a member. Returns how its record is claimed.
 */
const claimFor = Effect.fn('Generations.claimFor')(function* (request: SubmissionRequest) {
  if (Predicate.isUndefined(request.member)) {
    yield* claimDraft(request.ref, request.composition);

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
 * was being submitted. A stored record the submission's outcome may not follow stands as it is and is answered
 * unannounced. A record erased meanwhile fails as not found.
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

  const { isWritten, record } = yield* domain(() => {
    return storedAfter(generation)(outcome);
  });

  if (!isWritten) {
    return yield* domain(() => {
      return requireSingleGeneration(record);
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

  // Whatever the save finds, the claim is not submitted: a tombstone already there or a record erased meanwhile
  // needs nothing more.
  yield* Effect.asVoid(generations.save(generation.delete(now)));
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
 * Whether the group of a member that lost its claim keeps {@link MAX_GROUP_MEMBERS} images that were not deleted,
 * counted as the claim counts them (`liveGenerationRows`).
 */
const isGroupAtCap = Effect.fn('Generations.isGroupAtCap')(function* (group: GenerationRef) {
  const groupMemberships = yield* GroupMemberships;
  const members = yield* groupMemberships.members(group);

  const live = Array.filter(members, (member) => {
    return !member.isDeleted;
  });

  return Array.length(live) >= MAX_GROUP_MEMBERS;
});

/**
 * The generation another submission claimed first under the request ID. A claim is refused for one of two reasons the
 * repository does not tell apart (a record under the request ID exists, or the group keeps its most), so a claim that
 * lost to no stored record is read from the group as it stands: a group at its most refuses the member as full, any
 * other fails as a conflict that repeating the request resolves, since the record that won the claim was erased or
 * moved meanwhile. The group is read after the claim, so a group that reached its most or fell below it in between
 * answers as it stands then.
 */
const claimedFirst = Effect.fn('Generations.claimedFirst')(function* (generation: Generation) {
  const generations = yield* Generations;
  const stored = yield* generations.get(generation.ref);

  if (Option.isSome(stored) || Predicate.isUndefined(generation.groupId)) {
    return Option.getOrElse(Option.filter(stored, isSingleGeneration), Function.constant(generation));
  }

  const group = GenerationRefSchema.make({
    draftId: generation.draftId,
    requestId: generation.groupId,
  });

  if (yield* isGroupAtCap(group)) {
    return yield* groupFull();
  }

  return yield* StorageConflictError.make({
    message: 'Group changed concurrently; retry the same request',
  });
});

/**
 * Whether a failure of the provider call happened before its request was sent.
 */
const isNotSent = (failure: StudioFailure) => {
  if (!Predicate.isTagged(failure, 'BflError')) {
    return false;
  }

  return Predicate.isTagged(failure.reason, 'BflNotSent');
};

/**
 * Reports a defect of the provider call to the error reporters before the call's outcome is classified, which keeps
 * only whether the request was not sent.
 */
const reportDefect = (cause: Cause.Cause<StudioFailure>) => {
  if (!Cause.hasDies(cause)) {
    return Effect.void;
  }

  return ErrorReporter.report(cause);
};

/**
 * The generation after a failed provider call: rejected when the request never reached BFL, otherwise of uncertain
 * outcome, whatever the failure (a timeout, a lost response, an answer that does not say, a defect or an interruption).
 */
const failedSubmission = (generation: Generation, cause: Cause.Cause<StudioFailure>) => {
  const failure = Cause.findErrorOption(cause);

  if (Option.exists(failure, isNotSent)) {
    return generation.notSent();
  }

  return generation.uncertain();
};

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
      // A request interrupted meanwhile ends here: past the record claim it would count as paid with an unknown
      // outcome.
      yield* restore(Effect.void);
      const now = yield* DateTime.now;
      const { generation, isClaimed } = yield* claim(recordOf(request.ref, prepared, now));

      if (!isClaimed) {
        return yield* claimedFirst(generation);
      }

      yield* loadStandingGroup(generation);

      const outcome = yield* restore(services.generator.submit(prepared.submission, prepared.key)).pipe(
        Effect.tapCause(reportDefect),
        Effect.matchCause({
          onFailure: (cause) => {
            return failedSubmission(generation, cause);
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
