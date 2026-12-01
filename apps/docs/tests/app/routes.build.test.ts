import { NodeHttpServer } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Cause, Effect, Layer, String } from 'effect';
import { HttpClient, HttpRouter, HttpServer, HttpStaticServer } from 'effect/http';
import { staticClient } from 'fumadocs-core/search/client/orama-static';

/**
 * The prerendered site the build wrote, served as a static host serves it: files only, no server code.
 */
const builtSiteLayer = HttpRouter.serve(
  HttpStaticServer.layer({
    root: 'dist/client',
  }),
  {
    disableListenLog: true,
    disableLogger: true,
  },
).pipe(Layer.provideMerge(NodeHttpServer.layerTest));

/**
 * The text of the file the built site serves at a path, failing the test unless it is there.
 */
const servedText = Effect.fn('servedText')(function* (path: string) {
  const response = yield* HttpClient.get(path);

  assert.strictEqual(response.status, 200, path);

  return yield* response.text;
});

/**
 * The URLs of the results the browser's search finds for a query in the index the build exported.
 */
const searchedUrls = Effect.fn('searchedUrls')(function* (query: string) {
  const client = yield* HttpServer.addressFormattedWith((origin) => {
    return Effect.succeed(
      staticClient({
        from: String.concat(origin, '/api/search'),
      }),
    );
  });

  const results = yield* Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      return Promise.resolve(client.search(query));
    },
  });

  return Array.map(results, (result) => {
    return result.url;
  });
});

layer(builtSiteLayer)('The prerendered site', (it) => {
  it.effect('has a landing page that links into the docs', () => {
    return Effect.gen(function* () {
      const html = yield* servedText('/');

      assert.include(html, '<title>harness-kit</title>');
      assert.include(html, 'href="/docs"');
    });
  });

  it.effect('has the guide in the docs layout, with the sidebar linking it and the search button', () => {
    return Effect.gen(function* () {
      const html = yield* servedText('/docs/');

      assert.include(html, '<title>How harness-kit answers a hook | harness-kit</title>');
      assert.include(html, 'The dispatcher merges the Decisions');
      assert.include(html, 'href="/docs"');
      assert.include(html, 'aria-label="Open Search"');
    });
  });

  it.effect('has the data a navigation in the browser loads for the guide', () => {
    return Effect.gen(function* () {
      const data = yield* servedText('/docs.data');

      assert.include(data, 'index.mdx');
    });
  });

  it.effect('finds the guide when the browser searches the exported index for its words', () => {
    return Effect.gen(function* () {
      const urls = yield* searchedUrls('dispatcher');

      assert.include(urls, '/docs#the-dispatcher-merges-the-decisions');
    });
  });
});
