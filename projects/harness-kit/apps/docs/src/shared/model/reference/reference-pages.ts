import { encodeJson, type GeneratedPage } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Effect } from 'effect';

import type { HarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';
import { cliPage } from '#src/shared/model/reference/cli-page.ts';
import { configurationPage } from '#src/shared/model/reference/configuration-page.ts';
import { policiesPage } from '#src/shared/model/reference/policies-page.ts';
import { presetsPage } from '#src/shared/model/reference/presets-page.ts';
import { protocolPage } from '#src/shared/model/reference/protocol-page.ts';

/**
 * The folder below `content/docs/` the reference pages are written into, which only the build writes.
 */
export const REFERENCE_FOLDER = 'reference';

/**
 * The reference pages generated from harness-kit's reference, in the sidebar's order, with the folder's `meta.json`.
 */
export const referencePages = Effect.fn('referencePages')(function* (reference: HarnessKitReference) {
  const pages = yield* Effect.all([cliPage(reference), configurationPage(reference), protocolPage(reference), policiesPage(reference), presetsPage(reference)], {
    concurrency: 1,
  });

  const meta = yield* encodeJson({
    pages: ['cli', 'configuration', 'protocol', 'policies', 'presets'],
    title: 'Reference',
  });

  const metaPage: GeneratedPage = {
    file: `${REFERENCE_FOLDER}/meta.json`,
    text: `${meta}\n`,
  };

  return [...pages, metaPage];
});
