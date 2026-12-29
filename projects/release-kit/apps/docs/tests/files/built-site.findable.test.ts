import { assert, layer } from '@effect/vitest';
import { builtSiteLayer, servedText } from '@microeinhundert/docs/testing';
import { Effect } from 'effect';
import { SITE_URL } from 'virtual:docs-site';

layer(builtSiteLayer)('The release-kit site built for GitHub Pages, for link previews and agents', (it) => {
  it.effect('serves coding agents llms.txt and the Markdown of a guide', () => {
    return Effect.gen(function* () {
      const index = yield* servedText('llms.txt');
      const full = yield* servedText('llms-full.txt');
      const markdown = yield* servedText('markdown/docs/concepts/lanes.md');
      const page = yield* servedText('docs/concepts/lanes/');

      assert.include(index, `(${SITE_URL}markdown/docs/concepts/lanes.md)`);
      assert.include(full, '# Use several lanes');
      assert.match(markdown, /^# Use several lanes\n/u);
      assert.include(page, 'Copy Markdown');
    });
  });
});
