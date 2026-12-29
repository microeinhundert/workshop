import { generatedPagesMain } from '@microeinhundert/docs/generators';

import { writeGeneratedPages } from '#src/shared/lib/generated-pages.ts';

/**
 * Writes the pages the build generates from harness-kit into `content/docs/`, before
 * the build or the dev server reads the content (`npm run build`, `npm run dev`).
 */
generatedPagesMain(writeGeneratedPages);
