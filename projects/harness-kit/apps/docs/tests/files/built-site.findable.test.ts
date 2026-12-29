import { assert, layer } from '@effect/vitest';
import { builtSiteLayer, servedText } from '@microeinhundert/docs/testing';
import { Effect } from 'effect';
import { SITE_BASE, SITE_URL } from 'virtual:docs-site';

layer(builtSiteLayer)('The harness-kit site built for GitHub Pages, for link previews and agents', (it) => {
  it.effect('serves coding agents llms.txt and the Markdown of a guide', () => {
    return Effect.gen(function* () {
      const index = yield* servedText('llms.txt');
      const full = yield* servedText('llms-full.txt');
      const markdown = yield* servedText('markdown/docs/extending/how-a-hook-call-is-decided.md');
      const page = yield* servedText('docs/extending/how-a-hook-call-is-decided/');

      assert.include(index, `(${SITE_URL}markdown/docs/extending/how-a-hook-call-is-decided.md)`);
      assert.include(full, '# How a hook call is decided');
      assert.match(markdown, /^# How a hook call is decided\n/u);
      assert.include(page, 'Copy Markdown');
    });
  });

  it.effect('has a Glossary page of the harness terms, which a page links where it first uses one', () => {
    return Effect.gen(function* () {
      const glossary = yield* servedText('docs/glossary/');
      const guide = yield* servedText('docs/extending/how-a-hook-call-is-decided/');

      assert.include(glossary, '<title>Glossary | harness-kit</title>');
      assert.include(glossary, 'id="policy"');
      assert.include(glossary, 'id="package-manager"');
      assert.include(guide, `href="${SITE_BASE}docs/glossary#policy"`);
      assert.include(guide, `href="${SITE_BASE}docs/glossary#decision"`);
    });
  });

  it.effect("links each guide of Built-in Policies to its Policies' pages in the API reference, embedding none of them", () => {
    return Effect.gen(function* () {
      const git = yield* servedText('docs/policies/new-files/');

      assert.include(git, `href="${SITE_BASE}docs/reference/policies/new-file"`);
      assert.notInclude(git, 'id="at-a-glance"');
    });
  });
});
