import { pagesWithReadme } from '@microeinhundert/docs/contribution-files';
import { Effect } from 'effect';

import { referenceGeneration } from '#src/shared/lib/generated-pages.ts';
import { REFERENCE_FOLDER } from '#src/shared/model/reference/reference-pages.ts';

/**
 * Every page of the docs written by hand: the site's own and workspace-checks' README, read from the installed
 * package.
 */
export const docsPages = Effect.gen(function* () {
  const folder = yield* referenceGeneration.folder;

  return yield* pagesWithReadme(REFERENCE_FOLDER, folder, 'projects/workspace-checks/packages/workspace-checks/README.md');
});
