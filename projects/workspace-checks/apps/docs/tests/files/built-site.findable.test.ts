import { assert, layer } from '@effect/vitest';
import { builtSiteLayer, servedText } from '@microeinhundert/docs/tests/helpers/served-site.ts';
import { Effect } from 'effect';
import { SITE_URL } from 'virtual:docs-site';

layer(builtSiteLayer)('The workspace-checks site built for GitHub Pages, for search engines, link previews and agents', (it) => {
  it.effect('serves a sitemap with the guides and the reference and, for coding agents, llms.txt and the Markdown of the baseline guide', () => {
    return Effect.gen(function* () {
      const sitemap = yield* servedText('sitemap.xml');
      const index = yield* servedText('llms.txt');
      const full = yield* servedText('llms-full.txt');
      const markdown = yield* servedText('markdown/docs/baseline.md');
      const page = yield* servedText('docs/baseline/');

      assert.include(sitemap, `<loc>${SITE_URL}docs/harness-kit</loc>`);
      assert.include(sitemap, `<loc>${SITE_URL}docs/reference/checks</loc>`);
      assert.include(index, `(${SITE_URL}markdown/docs/baseline.md)`);
      assert.include(full, '# The baseline');
      assert.match(markdown, /^# The baseline\n/u);
      assert.include(page, 'Copy Markdown');
    });
  });
});
