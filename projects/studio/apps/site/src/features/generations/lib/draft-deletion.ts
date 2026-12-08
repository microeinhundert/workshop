import { DateTime, Effect, Option, Predicate } from 'effect';

import { releaseUploads } from '#src/features/drafts/lib/draft-uploads.ts';
import { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import type { Composition } from '#src/features/drafts/model/composition.ts';
import { requireUnusedDraft } from '#src/features/drafts/model/draft-deletion.ts';
import { imageIdsOf } from '#src/features/drafts/model/draft-image-ids.ts';
import { type DraftAddressSchema, DraftDeletionSchema } from '#src/features/drafts/model/draft-views.ts';
import { ImageNames } from '#src/features/drafts/model/image-names.ts';
import { Images } from '#src/features/drafts/model/image-store.ts';
import { isRecentClaim } from '#src/features/generations/lib/draft-claim.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * Whether a request claimed the draft less than a minute ago and has no generation record yet: the submission that
 * claimed it is about to write its record, so the draft is kept. An older claim without a record was abandoned and
 * blocks nothing, the bound a new submission applies too (`isRecentClaim`). A group's claim stores no claim time, so an
 * unrecorded one always holds the draft.
 */
const hasUnrecordedClaim = Effect.fnUntraced(function* (draft: Composition) {
  const { lastJob } = draft;

  if (Predicate.isUndefined(lastJob)) {
    return false;
  }

  const generations = yield* Generations;

  const claimed = yield* generations.get(
    GenerationRefSchema.make({
      draftId: draft.id,
      requestId: lastJob,
    }),
  );

  const now = yield* DateTime.now;

  if (Option.isSome(claimed)) {
    return false;
  }

  return Option.isNone(draft.claimedAt) || isRecentClaim(draft, now);
});

/**
 * Fails while the draft has a generation that was not deleted or a claim without a record. It runs on the draft as it is
 * stored when it is deleted (`CompositionRepository.discard`), so a request that claimed the draft meanwhile is seen.
 */
const checkUnused = Effect.fnUntraced(function* (draft: Composition) {
  const generations = yield* Generations;
  const hasLive = yield* generations.hasLive(draft.id);
  const isClaimed = yield* hasUnrecordedClaim(draft);

  yield* domain(() => {
    return requireUnusedDraft(hasLive || isClaimed);
  });
});

/**
 * Builds the operation that deletes a draft that has no generation left and removes the uploads it held once nothing
 * names them (`releaseUploads`). The row is deleted only while it holds the body the check saw, so a submission that
 * claims the draft first keeps it, and one that comes after finds no draft and pays nothing.
 */
export const deleteDraftOperation = () => {
  return Effect.fn('Generations.deleteDraft')(function* (address: typeof DraftAddressSchema.Type) {
    const compositions = yield* Compositions;
    const images = yield* Images;
    const imageNames = yield* ImageNames;
    const deleted = yield* compositions.discard(address.draftId, checkUnused);
    yield* releaseUploads({
      images,
      names: imageNames,
    })(address.draftId, imageIdsOf(deleted));

    return DraftDeletionSchema.make({
      deleted: true,
      draftId: address.draftId,
    });
  });
};
