import { assert, layer } from '@effect/vitest';
import { builtSiteLayer, servedText } from '@microeinhundert/docs/testing';
import { Effect } from 'effect';
import { SITE_URL } from 'virtual:docs-site';

layer(builtSiteLayer)('The workspace-checks site built for GitHub Pages, for link previews and agents', (it) => {
  it.effect('serves coding agents llms.txt and the Markdown of the baseline guide', () => {
    return Effect.gen(function* () {
      const index = yield* servedText('llms.txt');
      const full = yield* servedText('llms-full.txt');
      const markdown = yield* servedText('markdown/docs/baseline.md');
      const page = yield* servedText('docs/baseline/');

      assert.include(index, `(${SITE_URL}markdown/docs/baseline.md)`);
      assert.include(full, '# Adopt it on an existing repository');
      assert.match(markdown, /^# Adopt it on an existing repository\n/u);
      assert.include(markdown, '2 entries added, 0 removed.');
      assert.include(page, 'Copy Markdown');
    });
  });
});
