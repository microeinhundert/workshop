import { assert, layer } from '@effect/vitest';
import { builtSiteLayer, servedText } from '@microeinhundert/docs/testing';
import { Effect } from 'effect';
import { SITE_URL } from 'virtual:docs-site';

layer(builtSiteLayer)('The release-kit site built for GitHub Pages, for link previews and agents', (it) => {
  it.effect('serves coding agents llms.txt and the Markdown of the concepts', () => {
    return Effect.gen(function* () {
      const index = yield* servedText('llms.txt');
      const full = yield* servedText('llms-full.txt');
      const markdown = yield* servedText('markdown/docs/concepts/projects-targets-and-lanes.md');
      const page = yield* servedText('docs/concepts/projects-targets-and-lanes/');

      assert.include(index, `(${SITE_URL}markdown/docs/concepts/projects-targets-and-lanes.md)`);
      assert.include(full, '# Projects, targets and lanes');
      assert.match(markdown, /^# Projects, targets and lanes\n/u);
      assert.include(page, 'Copy Markdown');
    });
  });
});
