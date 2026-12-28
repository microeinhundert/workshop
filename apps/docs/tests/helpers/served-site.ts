import { NodeHttpServer, NodeServices } from '@effect/platform-node';
import { assert } from '@effect/vitest';
import { Array, Effect, Layer, Option, pipe, String } from 'effect';
import { HttpClient, HttpRouter, HttpServer, HttpStaticServer } from 'effect/http';
import { staticClient } from 'fumadocs-core/search/client/orama-static';
import { SITE_BASE } from 'virtual:docs-site';

import { SEARCH_INDEX_PATH } from '#src/shared/model/site-paths.ts';
import { BUILT_SITE } from '#src/shared/model/site-sources.ts';
import { builtSiteOf } from '#tests/helpers/built-site.ts';

/**
 * The site the build laid out for GitHub Pages, served as Pages serves it: files only, below the base path; with Node's
 * file system, to list its pages. Building it fails with the command that builds the site when there is none, or an
 * older one than its sources.
 */
export const builtSiteLayer = HttpRouter.serve(
  HttpStaticServer.layer({
    prefix: pipe(SITE_BASE, String.slice(0, -1)),
    root: BUILT_SITE,
  }),
  {
    disableListenLog: true,
    disableLogger: true,
  },
).pipe(Layer.provide(Layer.effectDiscard(builtSiteOf('.'))), Layer.provideMerge(NodeHttpServer.layerTest), Layer.provideMerge(NodeServices.layer));

/**
 * The status the built site answers a path with.
 */
export const servedStatus = Effect.fn('servedStatus')(function* (path: string) {
  const response = yield* HttpClient.get(path);

  return response.status;
});

/**
 * The text of the file the built site serves at a path below the base path, failing the test unless it is there.
 */
export const servedText = Effect.fn('servedText')(function* (path: string) {
  const url = String.concat(SITE_BASE, path);
  const response = yield* HttpClient.get(url);

  assert.strictEqual(response.status, 200, url);

  return yield* response.text;
});

/**
 * HTML with the entities React writes in text, an apostrophe, a quote and an ampersand, read back as characters.
 */
export const htmlText = (html: string) => {
  return pipe(html, String.replaceAll('&#x27;', "'"), String.replaceAll('&quot;', '"'), String.replaceAll('&amp;', '&'));
};

/**
 * The text of some HTML as a reader sees it, without its tags, so that a sentence or a command set in several elements
 * is found whole.
 */
export const visibleText = (html: string) => {
  return pipe(html, String.replaceAll(/<[^>]*>/gu, ''), htmlText);
};

/**
 * A URL the built HTML references below the base path, in an attribute or a module import: a page, a script, a
 * stylesheet.
 */
const SITE_URL_PATTERN = new RegExp(`"(?<url>${RegExp.escape(SITE_BASE)}[^"#]*)"`, 'gu');

/**
 * The URLs below the base path a page's HTML references.
 */
export const referencedUrls = (html: string): readonly string[] => {
  return pipe(
    html,
    String.matchAll(SITE_URL_PATTERN),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Option.toArray(Option.fromUndefinedOr(match.groups?.url));
    }),
    Array.dedupe,
  );
};

/**
 * The URLs of the results the browser's search finds for a query in the index the build exported.
 */
export const searchedUrls = Effect.fn('searchedUrls')(function* (query: string) {
  const client = yield* HttpServer.addressFormattedWith((origin) => {
    return Effect.succeed(
      staticClient({
        from: pipe(origin, String.concat(SITE_BASE), String.concat(SEARCH_INDEX_PATH)),
      }),
    );
  });

  const results = yield* Effect.promise(() => {
    return Promise.resolve(client.search(query));
  });

  return Array.map(results, (result) => {
    return result.url;
  });
});
