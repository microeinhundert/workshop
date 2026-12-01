import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { SITE_BASE } from '#src/shared/model/docs-site.ts';
import { brokenLinks } from '#src/shared/model/site-links.ts';
import { builtSite } from '#tests/helpers/built-site.ts';

layer(NodeServices.layer)('The links of the built site', (it) => {
  it.effect('lead to a page or file the site serves, and to a heading that page has, on every page', () => {
    return Effect.gen(function* () {
      const { files, pages } = yield* builtSite;

      assert.isAbove(pages.length, 40);
      assert.deepStrictEqual(brokenLinks(pages, SITE_BASE, files), []);
    });
  });
});
