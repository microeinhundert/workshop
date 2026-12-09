import { commandLinePage } from '@microeinhundert/docs/shared/model/command-line-reference.ts';
import { encodeJson, type GeneratedPage } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Effect } from 'effect';

import { configurationPage } from '#src/shared/model/reference/configuration-page.ts';
import type { ReleaseKitReference } from '#src/shared/model/release-kit-reference.ts';

/**
 * The folder below `content/docs/` the reference pages are written into, which only the build writes.
 */
export const REFERENCE_FOLDER = 'reference';

/**
 * The reference pages generated from release-kit's reference (the command line and the configuration), with the
 * folder's `meta.json`, which makes the folder the sidebar's API reference tab, apart from the guides.
 */
export const referencePages = Effect.fn('referencePages')(function* (reference: ReleaseKitReference) {
  const cli = yield* commandLinePage({
    description: 'Every command of release-kit, generated from its effect/cli command tree.',
    file: `${REFERENCE_FOLDER}/cli.mdx`,
    reference,
    title: 'Command line',
  });

  const configuration = yield* configurationPage(reference);

  const meta = yield* encodeJson({
    description: 'Every command, flag and configuration key',
    pages: ['cli', 'configuration'],
    root: true,
    title: 'API reference',
  });

  const metaPage: GeneratedPage = {
    file: `${REFERENCE_FOLDER}/meta.json`,
    text: `${meta}\n`,
  };

  return [cli, configuration, metaPage];
});
