import { Effect } from 'effect';

import type { ImageNames } from '#src/features/drafts/model/image-names.ts';
import type { Images } from '#src/features/drafts/model/image-store.ts';
import { ignoreCauseLogged } from '#src/shared/lib/logged-failures.ts';
import type { DraftId, ImageId } from '#src/shared/model/identifiers.ts';

/**
 * The collaborators removing an upload needs: the user's image store and the registry that says whether anything still
 * names an upload.
 */
export interface UploadServices {
  readonly images: Images['Service'];
  readonly names: ImageNames['Service'];
}

/**
 * Removes one upload with its previews unless a draft, a live generation or a claim of the draft without a record names
 * it. A failure to look or to remove, a defect included, leaves the upload stored and is logged with the draft and image ids: keeping an upload is the safe answer when
 * it is unknown whether anything names it.
 */
const releaseUpload = Effect.fnUntraced(function* (services: UploadServices, draftId: DraftId, imageId: ImageId) {
  const isNamed = yield* services.names.isNamed(draftId, imageId);

  if (isNamed) {
    return;
  }

  yield* services.images.remove(imageId);
});

/**
 * Builds the operation that removes the uploads a draft dropped, one at a time, each only once nothing names it. The
 * draft change that dropped them is committed first, and from then on no claim can name them again: a claim is
 * refused for a draft that no longer holds an image its submission was prepared with, so the answer of the check
 * cannot be overtaken.
 */
export const releaseUploads = (services: UploadServices) => {
  return Effect.fn('Drafts.releaseUploads')(function* (draftId: DraftId, imageIds: readonly ImageId[]) {
    yield* Effect.forEach(
      imageIds,
      (imageId) => {
        return releaseUpload(services, draftId, imageId).pipe(
          ignoreCauseLogged(
            Effect.logWarning('upload_release_failed').pipe(
              Effect.annotateLogs({
                draftId,
                imageId,
              }),
            ),
          ),
        );
      },
      {
        concurrency: 1,
        discard: true,
      },
    );
  });
};
