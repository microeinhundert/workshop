import { NodeHttpServer, NodeServices } from '@effect/platform-node';
import { assert } from '@effect/vitest';
import { Effect, Layer, pipe, String } from 'effect';
import { HttpClient, HttpRouter, HttpStaticServer } from 'effect/http';

import { SITE_BASE } from '#src/shared/model/docs-site.ts';
import { BUILT_SITE, checkBuiltSite } from '#tests/helpers/built-site.ts';

/**
 * The site the build laid out for GitHub Pages, served as Pages serves it: files only, below the base path; with Node's
 * file system, to list its pages. Building it fails with the command that builds the site when there is none.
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
).pipe(Layer.provide(Layer.effectDiscard(checkBuiltSite(BUILT_SITE))), Layer.provideMerge(NodeHttpServer.layerTest), Layer.provideMerge(NodeServices.layer));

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
