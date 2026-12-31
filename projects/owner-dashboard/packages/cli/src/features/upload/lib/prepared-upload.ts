import { Effect } from 'effect';

import { pageIdOf } from '#src/features/upload/api/page-id.ts';
import { builtPage } from '#src/features/upload/lib/built-page.ts';
import { committedState } from '#src/features/upload/lib/committed-state.ts';
import { filesToUpload } from '#src/features/upload/lib/files-to-upload.ts';
import { uploadText } from '#src/features/upload/model/upload.ts';

/**
 * What is uploaded, and where to.
 */
interface UploadPlan {
  readonly isTrial: boolean;
  /**
   * The folder of the page.
   */
  readonly page: string;
  readonly repository: string;
}

/**
 * Checks and builds the page, and gives what is uploaded as the text a session reads.
 *
 * What is quickly known is asked first, so nobody waits for the checks to learn that the address is missing.
 */
export const preparedUpload = Effect.fn('preparedUpload')(function* ({ isTrial, page, repository }: UploadPlan) {
  const slug = yield* pageIdOf(isTrial ? 'trial-page' : 'page');
  const label = yield* committedState(repository);
  const folder = yield* builtPage(page);
  const files = yield* filesToUpload(folder);

  return yield* uploadText({
    files,
    label,
    slug,
  });
});
