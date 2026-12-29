import { generatedPagesMain } from '@microeinhundert/docs/generators';

import { referenceGeneration } from '#src/shared/lib/generated-pages.ts';

/**
 * Writes the pages the build generates from workspace-checks's code into `content/docs/`, before the build or the dev
 * server reads the content (`npm run build`, `npm run dev`).
 */
generatedPagesMain(referenceGeneration.writeGeneratedPages);
