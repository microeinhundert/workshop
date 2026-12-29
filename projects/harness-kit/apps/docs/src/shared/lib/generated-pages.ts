import { writeChangedPages } from '@microeinhundert/docs/generators';
import { Effect } from 'effect';

import { harnessKitReference } from '#src/shared/lib/harness-kit-sources.ts';
import { REFERENCE_FOLDER, referencePages } from '#src/shared/model/reference/reference-pages.ts';

/**
 * Writes the reference pages, generated from harness-kit's reference, into the given content
 * folder, each only where its text changed, and removes the files of the reference folder that
 * no page is generated for any more, so a page whose source went away goes with it; it writes
 * nowhere else. No hand-written page embeds a generated one: the guides link to the reference.
 */
export const writeGeneratedPages = Effect.fn('writeGeneratedPages')(function* (contentFolder: string) {
  const reference = yield* harnessKitReference;
  const pages = yield* referencePages(reference);

  return yield* writeChangedPages(contentFolder, [REFERENCE_FOLDER], pages);
});
