import { assert, layer } from '@effect/vitest';
import { builtSiteLayer, servedText } from '@microeinhundert/docs/tests/helpers/served-site.ts';
import { findableSuite } from '@microeinhundert/docs/tests/suites/findable-suite.ts';
import { Effect } from 'effect';
import { SITE_BASE, SITE_URL } from 'virtual:docs-site';

findableSuite();

layer(builtSiteLayer)('The harness-kit site built for GitHub Pages, for search engines, link previews and agents', (it) => {
  it.effect('serves a sitemap with the Glossary and, for coding agents, llms.txt and the Markdown of the concepts', () => {
    return Effect.gen(function* () {
      const sitemap = yield* servedText('sitemap.xml');
      const index = yield* servedText('llms.txt');
      const full = yield* servedText('llms-full.txt');
      const markdown = yield* servedText('markdown/docs/concepts/policies-and-decisions.md');
      const page = yield* servedText('docs/concepts/policies-and-decisions/');

      assert.include(sitemap, `<loc>${SITE_URL}docs/glossary</loc>`);
      assert.include(index, `(${SITE_URL}markdown/docs/concepts/policies-and-decisions.md)`);
      assert.include(full, '# Policies and Decisions');
      assert.match(markdown, /^# Policies and Decisions\n/u);
      assert.include(page, 'Copy Markdown');
    });
  });

  it.effect('has a Glossary page of the harness terms, which a page links where it first uses one', () => {
    return Effect.gen(function* () {
      const glossary = yield* servedText('docs/glossary/');
      const concepts = yield* servedText('docs/concepts/policies-and-decisions/');

      assert.include(glossary, '<title>Glossary | harness-kit</title>');
      assert.include(glossary, 'id="policy"');
      assert.include(glossary, 'id="package-manager"');
      assert.include(concepts, `href="${SITE_BASE}docs/glossary#policy"`);
      assert.include(concepts, `href="${SITE_BASE}docs/glossary#decision"`);
    });
  });

  it.effect('opens each page of Built-in Policies with its "At a glance" card, generated from the constructors', () => {
    return Effect.gen(function* () {
      const git = yield* servedText('docs/policies/git-and-forge/');

      assert.include(git, 'id="at-a-glance"');
      assert.include(git, `href="${SITE_BASE}docs/reference/policies#push-target"`);
      assert.include(git, 'Guards against');
    });
  });
});
