import { assert, layer } from '@effect/vitest';
import { Array, Effect, pipe, Result, String } from 'effect';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { SITE_URL } from '#src/shared/model/docs-site.ts';
import { builtSiteLayer, servedText } from '#tests/helpers/served-site.ts';

/**
 * What every page's head holds, given the page's absolute URL: a description that is not empty, its Open Graph title
 * and URL, and its canonical URL.
 */
const pageTags = (url: string) => {
  return [/<meta content="[^"]+" name="description"\/>/u, /<meta content="[^"]+" property="og:title"\/>/u, new RegExp(RegExp.escape(`<meta content="${url}" property="og:url"/>`), 'u'), new RegExp(RegExp.escape(`<link href="${url}" rel="canonical"/>`), 'u')];
};

layer(builtSiteLayer)('The site built for GitHub Pages, for search engines, link previews and agents', (it) => {
  it.effect('gives every page a description, Open Graph tags and its canonical URL on GitHub Pages', () => {
    return Effect.gen(function* () {
      const missing = yield* Effect.forEach(
        docsSource.getPages(),
        Effect.fnUntraced(function* (page) {
          const html = yield* servedText(`${pipe(page.url, String.slice(1))}/`);
          const url = pipe(SITE_URL, String.slice(0, -1), String.concat(page.url));

          return Array.filterMap(pageTags(url), (tag) => {
            if (tag.test(html)) {
              return Result.failVoid;
            }

            return Result.succeed(`${page.url}: ${tag}`);
          });
        }),
        {
          concurrency: 4,
        },
      );

      assert.deepStrictEqual(Array.flatten(missing), []);
    });
  });

  it.effect('serves a sitemap of every page and, for coding agents, llms.txt, llms-full.txt and the Markdown each page links', () => {
    return Effect.gen(function* () {
      const sitemap = yield* servedText('sitemap.xml');
      const index = yield* servedText('llms.txt');
      const full = yield* servedText('llms-full.txt');
      const markdown = yield* servedText('markdown/docs/concepts/policies-and-decisions.md');
      const page = yield* servedText('docs/concepts/policies-and-decisions/');

      assert.include(sitemap, '<loc>https://microeinhundert.github.io/flux-person-compose-studio/docs/glossary</loc>');
      assert.include(index, '(https://microeinhundert.github.io/flux-person-compose-studio/markdown/docs/concepts/policies-and-decisions.md)');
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
      assert.include(concepts, 'href="/flux-person-compose-studio/docs/glossary#policy"');
      assert.include(concepts, 'href="/flux-person-compose-studio/docs/glossary#decision"');
    });
  });

  it.effect('opens each page of Built-in Policies with its "At a glance" card, generated from the constructors', () => {
    return Effect.gen(function* () {
      const git = yield* servedText('docs/policies/git-and-forge/');

      assert.include(git, 'id="at-a-glance"');
      assert.include(git, 'href="/flux-person-compose-studio/docs/reference/policies#push-target"');
      assert.include(git, 'Guards against');
    });
  });
});
