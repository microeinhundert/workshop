import { layer } from '@effect/vitest';
import { pipe, String } from 'effect';

import { markdownUrl } from '#src/shared/model/site-paths.ts';
import { assertNothingLost, KEEPS_ITS_SOURCE } from '#tests/helpers/page-losses.ts';
import { builtSiteLayer, servedText } from '#tests/helpers/served-site.ts';

/**
 * Registers the check that the Markdown of every page, for agents, keeps what its source holds, over the Markdown the
 * built sub-site serves: the build has compiled every page already, which would take the test run longer the more pages
 * a contribution has. The pages number at least `minimumPages`.
 */
export const builtPageMarkdownSuite = (minimumPages: number) => {
  layer(builtSiteLayer)('The Markdown of every page the built site serves, for agents', (it) => {
    it.effect(KEEPS_ITS_SOURCE, () => {
      return assertNothingLost(minimumPages, (page) => {
        return servedText(pipe(markdownUrl(page.url), String.slice(1)));
      });
    });
  });
};
