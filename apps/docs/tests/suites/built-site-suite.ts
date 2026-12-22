import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function, Match, Option, pipe, String } from 'effect';
import type { Folder, Node } from 'fumadocs-core/page-tree';
import { DOCS_TITLE, SITE_BASE } from 'virtual:docs-site';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { SEARCH_INDEX_PATH } from '#src/shared/model/site-paths.ts';
import { builtSiteLayer, htmlText, referencedUrls, searchedUrls, servedStatus, servedText } from '#tests/helpers/served-site.ts';

/**
 * The URL of the docs page the sidebar lists after the introduction, which the suites open as a sample.
 */
const samplePage = () => {
  return pipe(
    docsSource.getPages(),
    Array.findFirst((page) => {
      return page.url !== '/docs';
    }),
    Option.getOrThrow,
  );
};

/**
 * The URLs of a folder's pages in the sidebar's order, its own index first.
 */
const folderUrls = (folder: Folder): readonly string[] => {
  const index = Array.fromNullishOr(folder.index?.url);

  return [
    ...index,
    ...Array.flatMap(folder.children, (node: Node) => {
      return Match.value(node).pipe(
        Match.when(
          {
            type: 'page',
          },
          (page) => {
            return [page.url];
          },
        ),
        Match.when(
          {
            type: 'folder',
          },
          folderUrls,
        ),
        Match.orElse(Function.constant<readonly string[]>([])),
      );
    }),
  ];
};

/**
 * The first page of each of the sidebar's tabs (a root folder at the top of the page tree, which its tab links to),
 * below the base path: a page's sidebar lists only the pages of its own tab.
 */
const tabPages = () => {
  const tabs = Array.filter(docsSource.pageTree.children, (node): node is Folder => {
    return node.type === 'folder' && node.root === true;
  });

  return Array.getSomes(
    Array.map(tabs, (tab) => {
      return Option.map(Array.head(folderUrls(tab)), (url) => {
        return `${pipe(url, String.slice(1))}/`;
      });
    }),
  );
};

/**
 * Registers the suite that serves the sub-site built for GitHub Pages and checks the landing page, the docs layout,
 * every page, every URL a page references, the data a navigation loads, the fallback page and the search of the
 * exported index: every page the docs source lists must be built.
 */
export const builtSiteSuite = () => {
  layer(builtSiteLayer)('The site built for GitHub Pages', (it) => {
    it.effect('has a landing page below the base path, with the project name as its title', () => {
      return Effect.gen(function* () {
        const html = yield* servedText('');

        assert.include(html, `<title>${DOCS_TITLE}</title>`);
        assert.include(referencedUrls(html), pipe(SITE_BASE, String.concat('docs')));
      });
    });

    it.effect('shows what the texts of the landing page quote as code, with no backtick left', () => {
      return Effect.gen(function* () {
        const html = yield* servedText('');

        assert.notInclude(pipe(html, String.replaceAll(/<script[\s\S]*?<\/script>/gu, '')), '`');
      });
    });

    it.effect('has the introduction in the docs layout, with the search button and a sidebar that links every page, from the first page of its tab', () => {
      return Effect.gen(function* () {
        const html = yield* servedText('docs/');

        const tabs = yield* Effect.forEach(tabPages(), servedText, {
          concurrency: 1,
        });

        const linked = Array.flatMap([html, ...tabs], referencedUrls);

        const unlinked = Array.filter(docsSource.getPages(), (page) => {
          return !Array.contains(linked, pipe(SITE_BASE, String.slice(0, -1), String.concat(page.url)));
        });

        assert.include(html, `| ${DOCS_TITLE}</title>`);
        assert.include(html, 'aria-label="Open Search"');
        assert.deepStrictEqual(
          Array.map(unlinked, (page) => {
            return page.url;
          }),
          [],
        );
      });
    });

    it.effect('renders every page of the sidebar with its title', () => {
      return Effect.gen(function* () {
        const pages = docsSource.getPages();

        const untitled = yield* Effect.filter(
          pages,
          Effect.fnUntraced(function* (page) {
            const html = yield* servedText(`${pipe(page.url, String.slice(1))}/`);

            return !pipe(htmlText(html), String.includes(`<title>${page.data.title} | ${DOCS_TITLE}</title>`));
          }),
          {
            concurrency: 4,
          },
        );

        assert.isAtLeast(pages.length, docsSource.getPages().length);
        assert.deepStrictEqual(
          Array.map(untitled, (page) => {
            return page.url;
          }),
          [],
        );
      });
    });

    it.effect('serves every page, script and stylesheet the pages reference below the base path', () => {
      return Effect.gen(function* () {
        const sample = pipe(samplePage().url, String.slice(1), String.concat('/'));

        const pages = yield* Effect.forEach(['', 'docs/', sample], servedText, {
          concurrency: 1,
        });

        const urls = Array.dedupe(Array.flatMap(pages, referencedUrls));

        const statuses = yield* Effect.forEach(urls, servedStatus, {
          concurrency: 'unbounded',
        });

        assert.isAbove(urls.length, 10);
        assert.deepStrictEqual(statuses, Array.replicate(200, urls.length));
      });
    });

    it.effect('has the data a navigation in the browser loads for the introduction', () => {
      return Effect.gen(function* () {
        const data = yield* servedText('docs.data');

        assert.include(data, 'index.mdx');
      });
    });

    it.effect('serves no data beside the files of the resource routes, which no navigation loads', () => {
      return Effect.gen(function* () {
        const paths = ['llms.txt.data', 'llms-full.txt.data', 'sitemap.xml.data', `${SEARCH_INDEX_PATH}.data`, `markdown${samplePage().url}.md.data`];

        const statuses = yield* Effect.forEach(
          paths,
          (path) => {
            return servedStatus(String.concat(SITE_BASE, path));
          },
          {
            concurrency: 'unbounded',
          },
        );

        assert.deepStrictEqual(statuses, Array.replicate(404, paths.length));
      });
    });

    it.effect('answers a path with no page with the page that routes it in the browser', () => {
      return Effect.gen(function* () {
        const html = yield* servedText('404.html');

        assert.include(html, `${SITE_BASE}assets/entry.client-`);
      });
    });

    it.effect('finds a page when the browser searches the exported index for its title', () => {
      return Effect.gen(function* () {
        const page = samplePage();
        const urls = yield* searchedUrls(page.data.title ?? '');

        // A result links through React Router, which puts the base path in front of the route.
        assert.isTrue(
          Array.some(urls, (url) => {
            return pipe(url, String.startsWith(page.url));
          }),
        );
      });
    });
  });
};
