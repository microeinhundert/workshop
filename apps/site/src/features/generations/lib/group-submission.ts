import { Array, DateTime, Effect, HashSet, Option, Result } from 'effect';
import { Digest } from 'effect/crypto';

import { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import type { Composition } from '#src/features/drafts/model/composition.ts';
import { claimSubmission, requireUnclaimed } from '#src/features/drafts/model/submission-claim.ts';
import { submissionClaim } from '#src/features/generations/lib/draft-claim.ts';
import type { MemberSubmission, SubmissionServices } from '#src/features/generations/lib/generation-submission.ts';
import { loadGroup, loadMembers, projectGroup, type RecordServices } from '#src/features/generations/lib/group-records.ts';
import { prepareSubmission } from '#src/features/generations/lib/submission-preparation.ts';
import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { requireGeneration, requireVisibleGeneration } from '#src/features/generations/model/generation-guards.ts';
import { type GenerationRecord, requireGenerationGroup } from '#src/features/generations/model/generation-record.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { GROUP_WORK_PER_CALL } from '#src/features/generations/model/group-members.ts';
import { type GroupRequest, groupRequestMembers, requireGroupRequestCount, requireUncorrectedGroupDraft, requireUnreservedRequestId } from '#src/features/generations/model/group-request.ts';
import type { GroupAdditionRequestSchema, GroupStartRequestSchema } from '#src/features/generations/model/group-views.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { DraftId, GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * The collaborators a group request uses: the record steps, draft references for the pre-claim checks, the digests
 * that name the images it adds and the member submission it repeats.
 */
interface GroupSubmissionServices<Failure, Requirements> extends RecordServices {
  readonly digest: Digest.Digest['Service'];
  readonly drafts: SubmissionServices['drafts'];
  readonly submitMember: (ref: GenerationRef, member: MemberSubmission) => Effect.Effect<unknown, Failure, Requirements>;
}

/**
 * Fails unless a group request asks for a valid number of images under a request ID a caller may use.
 */
const requireGroupRequest = (draftId: DraftId, request: GroupRequest) => {
  return Result.gen(function* () {
    yield* requireGroupRequestCount(request.count);
    yield* requireUnreservedRequestId({
      draftId,
      requestId: request.requestId,
    });
  });
};

/**
 * Fails unless the record is a group that is still visible.
 */
const requireLiveGroup = (found: Option.Option<GenerationRecord>) => {
  return Result.gen(function* () {
    const record = yield* requireGeneration(found, 'Generation group not found');
    const group = yield* requireGenerationGroup(record);
    yield* requireVisibleGeneration(group);

    return group;
  });
};

/**
 * Fails while the draft's individual generation stands, before anything is prepared; the claim itself is judged again
 * when it is written.
 */
const requireClaimableDraft = Effect.fn('Generations.requireClaimableDraft')(function* (composition: Composition, ref: GenerationRef) {
  const claim = yield* submissionClaim(composition, ref);

  yield* domain(() => {
    return requireUnclaimed(composition, claim);
  });
});

/**
 * Claims the draft for the group, judging the claim against the draft as it is written, so a group started meanwhile
 * is seen; a draft whose individual generation still stands refuses it.
 */
const claimDraftForGroup = Effect.fn('Generations.claimDraftForGroup')(function* (ref: GenerationRef) {
  const compositions = yield* Compositions;

  yield* compositions.change(
    ref.draftId,
    Effect.fnUntraced(function* (composition) {
      const claim = yield* submissionClaim(composition, ref);
      const now = yield* DateTime.now;

      return yield* domain(() => {
        return claimSubmission(composition, claim, now);
      });
    }),
  );
});

/**
 * Claims the draft and then the group record; an interruption waits, so the draft never names a group that was not
 * claimed because the request ended between the two.
 */
const claimBoth = Effect.fn('Generations.claimBoth')(function* (ref: GenerationRef, candidate: GenerationGroup) {
  yield* claimDraftForGroup(ref);
  const generations = yield* Generations;
  yield* generations.claim(candidate);
}, Effect.uninterruptible);

/**
 * Creates a new group after the same pre-claim checks a single submission makes: it claims the draft as its
 * submitted request, then the group record; a correction draft starts no group. A concurrent claim of the same
 * request ID wins silently.
 */
const claimGroup = Effect.fn('Generations.claimGroup')(function* <Failure, Requirements>(services: GroupSubmissionServices<Failure, Requirements>, composition: Composition, ref: GenerationRef) {
  yield* domain(() => {
    return requireUncorrectedGroupDraft(composition);
  });
  yield* requireClaimableDraft(composition, ref);
  yield* prepareSubmission(services.drafts, composition);
  const now = yield* DateTime.now;

  const candidate = yield* domain(() => {
    return GenerationGroup.create({
      composition,
      now,
      ref,
    });
  });

  yield* claimBoth(ref, candidate);
});

/**
 * Returns the live group under the request ID, claiming a new group from its draft first when none exists.
 */
const findOrClaim = Effect.fn('Generations.findOrClaim')(function* <Failure, Requirements>(services: GroupSubmissionServices<Failure, Requirements>, ref: GenerationRef) {
  const generations = yield* Generations;
  const existing = yield* generations.get(ref);

  if (Option.isNone(existing)) {
    const composition = yield* services.draftAccess.composition(ref.draftId);
    yield* claimGroup(services, composition, ref);
  }

  const found = yield* generations.get(ref);

  return yield* domain(() => {
    return requireLiveGroup(found);
  });
});

/**
 * The references of the images a request adds to a group, named from the digest of the group's and the request's IDs.
 */
const requestMembers = Effect.fn('Generations.requestMembers')(function* (digest: Digest.Digest['Service'], group: GenerationGroup, request: GroupRequest) {
  const requestDigest = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(`${group.requestId}/${request.requestId}`));

  return yield* domain(() => {
    return groupRequestMembers(group.draftId, requestDigest, request.count);
  });
});

/**
 * The images of a request that have not joined the group yet, in request order.
 */
const unsubmittedMembers = Effect.fn('Generations.unsubmittedMembers')(function* (digest: Digest.Digest['Service'], group: GenerationGroup, request: GroupRequest) {
  const requested = yield* requestMembers(digest, group, request);
  const members = yield* loadMembers(group);

  const joined = HashSet.fromIterable(
    Array.map(members, (member) => {
      return member.requestId;
    }),
  );

  return Array.filter(requested, (ref) => {
    return !HashSet.has(joined, ref.requestId);
  });
});

/**
 * Submits the next slice of a request's images that have not joined the group yet, re-checking before each one that
 * the group was not deleted, and answers whether any remain for a later call.
 */
const submitNextMembers = Effect.fn('Generations.submitNextMembers')(function* <Failure, Requirements>(services: GroupSubmissionServices<Failure, Requirements>, group: GenerationGroup, request: GroupRequest) {
  const unsubmitted = yield* unsubmittedMembers(services.digest, group, request);

  const composition = yield* domain(() => {
    return group.requireInput();
  });

  yield* Effect.forEach(
    Array.take(unsubmitted, GROUP_WORK_PER_CALL),
    Effect.fnUntraced(function* (ref) {
      yield* loadGroup(services.draftAccess, group.ref);
      yield* services.submitMember(ref, {
        composition,
        membership: {
          groupId: group.requestId,
          origin: 'bulk',
        },
      });
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );

  return Array.length(unsubmitted) > GROUP_WORK_PER_CALL;
});

/**
 * Submits the next slice of a request's images into the group and answers the projected group, with whether images of
 * the request remain to be submitted by repeating it.
 */
const growGroup = Effect.fn('Generations.growGroup')(function* <Failure, Requirements>(services: GroupSubmissionServices<Failure, Requirements>, group: GenerationGroup, request: GroupRequest) {
  const submissionRemaining = yield* submitNextMembers(services, group, request);
  const detail = yield* projectGroup(services.events, group);

  return {
    ...detail,
    submissionRemaining,
  };
});

/**
 * Builds the group requests, each taking its decoded request: starting a group of images from a draft, whose request
 * ID names the group, and adding images to an existing group under a request ID of their own. Repeating either request
 * with its ID submits only the images that have not joined yet.
 */
export const groupRequestOperations = <Failure, Requirements>(services: GroupSubmissionServices<Failure, Requirements>) => {
  return {
    addToGroup: Effect.fn('Generations.addToGroup')(function* (addition: typeof GroupAdditionRequestSchema.Type) {
      const request = {
        count: addition.count,
        requestId: addition.additionRequestId,
      };

      yield* domain(() => {
        return requireGroupRequest(addition.draftId, request);
      });
      const group = yield* loadGroup(services.draftAccess, addition);

      return yield* growGroup(services, group, request);
    }),
    submitGroup: Effect.fn('Generations.submitGroup')(function* (start: typeof GroupStartRequestSchema.Type) {
      const request = {
        count: start.count,
        requestId: start.requestId,
      };

      yield* domain(() => {
        return requireGroupRequest(start.draftId, request);
      });
      const group = yield* findOrClaim(services, start);

      return yield* growGroup(services, group, request);
    }),
  };
};
