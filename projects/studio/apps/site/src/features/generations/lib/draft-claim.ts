import { DateTime, Duration, Effect, Option, pipe, Predicate } from 'effect';

import { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import type { Composition } from '#src/features/drafts/model/composition.ts';
import { requireHeldImages, requireSubmissionClaim, requireUnclaimed, type SubmissionClaim } from '#src/features/drafts/model/submission-claim.ts';
import { type GenerationRecord, isSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { isGenerationFailed } from '#src/features/generations/model/generation-status.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * How long a claim holds a draft while no record of the claiming generation exists yet. A submission writes its record
 * right after its claim, so a claim still without one after this long was abandoned.
 */
const CLAIM_GRACE = Duration.minutes(1);

/**
 * Whether a generation record was deleted.
 */
const isDeleted: Predicate.Predicate<GenerationRecord> = ({ isDeleted: deleted }) => {
  return deleted;
};

/**
 * Whether a generation record ended in failure.
 */
const hasFailed: Predicate.Predicate<GenerationRecord> = ({ status }) => {
  return isGenerationFailed(status);
};

/**
 * Whether the request a draft names no longer stands in the way of another submission: a generation group,
 * which lives beside individual generations, a deleted generation, or one that ended in failure and delivered no
 * image. A generation that is still running, finished or of uncertain outcome stands.
 */
const isReplaceable: Predicate.Predicate<GenerationRecord> = pipe(Predicate.not(isSingleGeneration), Predicate.or(isDeleted), Predicate.or(hasFailed));

/**
 * Whether a claim without a record still holds the draft: an individual generation claimed it less than `CLAIM_GRACE` ago.
 * Draft deletion judges an unrecorded claim by the same bound.
 */
export const isRecentClaim = ({ claimedAt }: Composition, now: DateTime.Utc) => {
  return Option.exists(claimedAt, (at) => {
    return Duration.isLessThan(DateTime.distance(at, now), CLAIM_GRACE);
  });
};

/**
 * Whether the draft's named request still stands: by its record, or, while it has none, by how recently an individual
 * generation claimed the draft.
 */
const isStanding = (named: Option.Option<GenerationRecord>, composition: Composition, now: DateTime.Utc) => {
  return Option.match(named, {
    onNone: () => {
      return isRecentClaim(composition, now);
    },
    onSome: Predicate.not(isReplaceable),
  });
};

/**
 * The claim a submission, individual or group, lays on its draft: it supersedes the request the draft names once that
 * request no longer stands.
 */
const submissionClaim = Effect.fnUntraced(function* (composition: Composition, ref: GenerationRef, isIndividual: boolean) {
  const { lastJob } = composition;

  const claim: SubmissionClaim = {
    isIndividual,
    requestId: ref.requestId,
    supersedes: Option.none(),
  };

  if (Predicate.isUndefined(lastJob) || lastJob === ref.requestId) {
    return claim;
  }

  const generations = yield* Generations;

  const named = yield* generations.get(
    GenerationRefSchema.make({
      draftId: ref.draftId,
      requestId: lastJob,
    }),
  );

  const now = yield* DateTime.now;

  if (isStanding(named, composition, now)) {
    return claim;
  }

  return {
    ...claim,
    supersedes: Option.some(lastJob),
  };
});

/**
 * Fails while another request stands on the draft, before anything is prepared; the claim itself is judged again when
 * it is written.
 */
export const loadClaimableDraft = Effect.fn('Generations.loadClaimableDraft')(function* (composition: Composition, ref: GenerationRef) {
  const claim = yield* submissionClaim(composition, ref, false);

  yield* domain(() => {
    return requireUnclaimed(composition, claim);
  });
});

/**
 * Takes the draft for a submission prepared from the given composition, judging the claim against the draft as it is
 * written, so a request that claimed it meanwhile is seen, and refusing it when the draft no longer holds an upload the
 * composition names: a draft that dropped an upload may have it removed, so no request is claimed that names one.
 */
export const claimDraft = Effect.fn('Generations.claimDraft')(function* (ref: GenerationRef, isIndividual: boolean, prepared: Composition) {
  const compositions = yield* Compositions;

  yield* compositions.change(
    ref.draftId,
    Effect.fnUntraced(function* (composition) {
      yield* domain(() => {
        return requireHeldImages(composition, prepared);
      });

      const claim = yield* submissionClaim(composition, ref, isIndividual);
      const now = yield* DateTime.now;

      return yield* domain(() => {
        return requireSubmissionClaim(composition, claim, now);
      });
    }),
  );
});
