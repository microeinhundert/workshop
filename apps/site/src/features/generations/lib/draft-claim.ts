import { Effect, Option, Predicate } from 'effect';

import type { Composition } from '#src/features/drafts/model/composition.ts';
import type { SubmissionClaim } from '#src/features/drafts/model/submission-claim.ts';
import { type GenerationRecord, isSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { isGenerationFailed } from '#src/features/generations/model/generation-status.ts';
import { type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * Whether the request a draft names no longer stands in the way of another individual generation: a generation group,
 * which lives beside individual generations, a deleted generation, or one that ended in failure and delivered no
 * image. A generation that is still running, finished or of uncertain outcome stands.
 */
const isReplaceable = (record: GenerationRecord) => {
  return !isSingleGeneration(record) || record.isDeleted || isGenerationFailed(record.status);
};

/**
 * The claim an individual generation lays on its draft: it supersedes the request the draft names when no record of
 * that request exists or the record no longer stands in the way.
 */
export const submissionClaim = Effect.fn('Generations.submissionClaim')(function* ({ lastJob }: Composition, ref: GenerationRef) {
  const unclaimed: SubmissionClaim = {
    requestId: ref.requestId,
    supersedes: Option.none(),
  };

  if (Predicate.isUndefined(lastJob) || lastJob === ref.requestId) {
    return unclaimed;
  }

  const generations = yield* Generations;

  const named = yield* generations.get(
    GenerationRefSchema.make({
      draftId: ref.draftId,
      requestId: lastJob,
    }),
  );

  const stands = Option.exists(named, Predicate.not(isReplaceable));

  if (stands) {
    return unclaimed;
  }

  return {
    ...unclaimed,
    supersedes: Option.some(lastJob),
  };
});
