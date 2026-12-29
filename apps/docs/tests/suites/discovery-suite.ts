import { assert, layer } from '@effect/vitest';
import { pngSize } from '@microeinhundert/test-kit/images';
import { Array, Effect, Option, pipe, Result, String, Tuple } from 'effect';
import { HttpClient } from 'effect/http';
import { RELEASE, SITE_BASE, SITE_URL } from 'virtual:docs-site';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { coverageText } from '#src/shared/model/covered-release.ts';
import { markdownUrl, SOCIAL_CARD_PATH } from '#src/shared/model/site-paths.ts';
import { builtSiteLayer, servedText } from '#tests/helpers/served-site.ts';

/**
 * The tag of a page's head that names the social card a link preview shows, by its absolute URL.
 */
const SOCIAL_CARD_TAG = new RegExp(RegExp.escape(`<meta content="${SITE_URL}${SOCIAL_CARD_PATH}" property="og:image"/>`), 'u');

/**
 * A line that names a covered version.
 */
const COVERAGE_LINE = /^Covers version /mu;

/**
 * What every page's head holds, given the page's absolute URL: a description that is not empty, its Open Graph title,
 * URL and image, the large card, and its canonical URL.
 */
const pageTags = (url: string) => {
  return [
    /<meta content="[^"]+" name="description"\/>/u,
    /<meta content="[^"]+" property="og:title"\/>/u,
    new RegExp(RegExp.escape(`<meta content="${url}" property="og:url"/>`), 'u'),
    SOCIAL_CARD_TAG,
    /<meta content="summary_large_image" name="twitter:card"\/>/u,
    new RegExp(RegExp.escape(`<link href="${url}" rel="canonical"/>`), 'u'),
  ];
};

/**
 * The text of the files that list the pages.
 */
interface ListingFiles {
  readonly full: string;
  readonly index: string;
  readonly sitemap: string;
}

/**
 * The files of the three that list the pages and leave out the page at the URL: the sitemap by its absolute URL,
 * `llms.txt` by the link to the page's Markdown, and `llms-full.txt` by the page's title.
 */
const missingFromFiles = (url: string, title: string, files: ListingFiles) => {
  const listed = [
    Tuple.make('sitemap.xml', pipe(files.sitemap, String.includes(`<loc>${pipe(SITE_URL, String.slice(0, -1))}${url}</loc>`))),
    Tuple.make('llms.txt', pipe(files.index, String.includes(String.concat(`(${SITE_URL}`, `${pipe(markdownUrl(url), String.slice(1))})`)))),
    Tuple.make('llms-full.txt', pipe(files.full, String.includes(`# ${title}`))),
  ];

  return Array.filterMap(listed, ([file, present]) => {
    if (present) {
      return Result.failVoid;
    }

    return Result.succeed(file);
  });
};

/**
 * Registers the suite that checks what search engines, link previews and coding agents read of the built sub-site:
 * every page's head, the social card, the sitemap, `llms.txt`, `llms-full.txt` and each page's Markdown: every page the
 * docs source lists must be built.
 */
export const discoverySuite = () => {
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

        const landing = yield* servedText('');

        assert.deepStrictEqual(Array.flatten(missing), []);
        assert.match(landing, SOCIAL_CARD_TAG);
      });
    });

    it.effect('serves the social card every page names as a 1200 by 630 PNG', () => {
      return Effect.gen(function* () {
        const response = yield* HttpClient.get(String.concat(SITE_BASE, SOCIAL_CARD_PATH));
        const bytes = yield* response.arrayBuffer;

        assert.strictEqual(response.status, 200);
        assert.deepStrictEqual(
          pngSize(new Uint8Array(bytes)),
          Option.some({
            height: 630,
            width: 1200,
          }),
        );
      });
    });

    it.effect('serves a sitemap of every page and, for coding agents, llms.txt, llms-full.txt and the Markdown each page links', () => {
      return Effect.gen(function* () {
        const pages = docsSource.getPages();
        const sitemap = yield* servedText('sitemap.xml');
        const index = yield* servedText('llms.txt');
        const full = yield* servedText('llms-full.txt');

        const files: ListingFiles = {
          full,
          index,
          sitemap,
        };

        const missing = Array.filter(pages, (page) => {
          return Array.isReadonlyArrayNonEmpty(missingFromFiles(page.url, page.data.title ?? '', files));
        });

        assert.deepStrictEqual(
          Array.map(missing, (page) => {
            return page.url;
          }),
          [],
        );
      });
    });

    it.effect("names the version the docs cover in llms.txt and every page's Markdown, and none for a project without a package", () => {
      return Effect.gen(function* () {
        const expected = coverageText(RELEASE);

        const paths = [
          'llms.txt',
          ...Array.map(docsSource.getPages(), (page) => {
            return pipe(markdownUrl(page.url), String.slice(1));
          }),
        ];

        const wrong = yield* Effect.filter(
          paths,
          Effect.fnUntraced(function* (path) {
            const text = yield* servedText(path);

            return Option.match(expected, {
              onNone: () => {
                return COVERAGE_LINE.test(text);
              },
              onSome: (line) => {
                return !pipe(text, String.includes(`\n\n${line}\n\n`));
              },
            });
          }),
          {
            concurrency: 4,
          },
        );

        assert.deepStrictEqual(wrong, []);
      });
    });

    it.effect("serves each page's Markdown, which starts with its title, and offers it from the page", () => {
      return Effect.gen(function* () {
        const page = yield* Effect.fromNullishOr(docsSource.getPages()[0]);
        const markdown = yield* servedText(pipe(markdownUrl(page.url), String.slice(1)));
        const html = yield* servedText(`${pipe(page.url, String.slice(1))}/`);

        assert.match(markdown, new RegExp(`^# ${RegExp.escape(page.data.title ?? '')}\\n`, 'u'));
        assert.include(html, 'Copy Markdown');
      });
    });
  });
};
