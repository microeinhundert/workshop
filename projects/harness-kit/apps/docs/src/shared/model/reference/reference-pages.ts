import { encodeJson, type GeneratedPage } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Effect } from 'effect';

import type { HarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';
import { cliPage } from '#src/shared/model/reference/cli-page.ts';
import { configurationPage } from '#src/shared/model/reference/configuration-page.ts';
import { policiesPages } from '#src/shared/model/reference/policies-page.ts';
import { presetsPage } from '#src/shared/model/reference/presets-page.ts';
import { protocolPage } from '#src/shared/model/reference/protocol-page.ts';

/**
 * The folder below `content/docs/` the reference pages are written into, which only the build writes.
 */
export const REFERENCE_FOLDER = 'reference';

/**
 * The reference pages generated from harness-kit's reference, with the folder's `meta.json`, which makes the folder
 * the sidebar's API reference tab, apart from the guides.
 */
export const referencePages = Effect.fn('referencePages')(function* (reference: HarnessKitReference) {
  const pages = yield* Effect.all([cliPage(reference), configurationPage(reference), protocolPage(reference), presetsPage(reference)], {
    concurrency: 1,
  });

  const policies = yield* policiesPages(reference);

  const meta = yield* encodeJson({
    description: 'Every command, key, Policy and message',
    pages: ['cli', 'configuration', 'presets', 'protocol', '---Built-in Policies---', '...policies'],
    root: true,
    title: 'API reference',
  });

  const metaPage: GeneratedPage = {
    file: `${REFERENCE_FOLDER}/meta.json`,
    text: `${meta}\n`,
  };

  return [...pages, ...policies, metaPage];
});
