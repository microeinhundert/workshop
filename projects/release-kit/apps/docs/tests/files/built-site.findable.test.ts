import { assert, layer } from '@effect/vitest';
import { builtSiteLayer, servedText } from '@microeinhundert/docs/tests/helpers/served-site.ts';
import { findableSuite } from '@microeinhundert/docs/tests/suites/findable-suite.ts';
import { Effect } from 'effect';
import { SITE_URL } from 'virtual:docs-site';

findableSuite();

layer(builtSiteLayer)('The release-kit site built for GitHub Pages, for search engines, link previews and agents', (it) => {
  it.effect('serves a sitemap with the guides and the reference and, for coding agents, llms.txt and the Markdown of the concepts', () => {
    return Effect.gen(function* () {
      const sitemap = yield* servedText('sitemap.xml');
      const index = yield* servedText('llms.txt');
      const full = yield* servedText('llms-full.txt');
      const markdown = yield* servedText('markdown/docs/concepts/projects-targets-and-lanes.md');
      const page = yield* servedText('docs/concepts/projects-targets-and-lanes/');

      assert.include(sitemap, `<loc>${SITE_URL}docs/troubleshooting</loc>`);
      assert.include(sitemap, `<loc>${SITE_URL}docs/reference/configuration</loc>`);
      assert.include(index, `(${SITE_URL}markdown/docs/concepts/projects-targets-and-lanes.md)`);
      assert.include(full, '# Projects, targets and lanes');
      assert.match(markdown, /^# Projects, targets and lanes\n/u);
      assert.include(page, 'Copy Markdown');
    });
  });
});
