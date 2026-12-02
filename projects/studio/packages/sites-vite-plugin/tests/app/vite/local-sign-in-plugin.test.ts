import { assert, layer } from '@effect/vitest';
import { Effect, Function, Layer, Option } from 'effect';
import { FetchHttpClient, Headers, HttpClient } from 'effect/http';
import { type Connect, createServer, type Plugin } from 'vite-plus';

import { localSignInPlugin } from '#src/app/vite/local-sign-in-plugin.ts';

/**
 * Answers every request the sign-in middleware forwards with what the application would see of it: the signed-in
 * user's id and the cookies, in response headers.
 */
const echoApplication: Connect.NextHandleFunction = (request, response) => {
  response
    .writeHead(200, {
      'x-seen-cookie': request.headers.cookie ?? '',
      'x-seen-raw-user': String(request.rawHeaders.includes('oai-authenticated-user-id')),
      'x-seen-user': String(request.headers['oai-authenticated-user-id'] ?? ''),
    })
    .end();
};

/**
 * A plugin that installs {@link echoApplication} after the sign-in middleware.
 */
const ECHO: Plugin = {
  configureServer: (server) => {
    server.middlewares.use(echoApplication);
  },
  name: 'echo-application',
};

/**
 * A Vite development server on a free loopback port with the sign-in emulation, closed with the scope; its base URL.
 */
const devServer = Effect.acquireRelease(
  Effect.gen(function* () {
    const server = yield* Effect.promise(() => {
      return createServer({
        configFile: false,
        logLevel: 'silent',
        plugins: [localSignInPlugin(), ECHO],
        server: {
          host: '127.0.0.1',
          port: 0,
          ws: false,
        },
      });
    });

    return yield* Effect.promise(() => {
      return server.listen();
    });
  }),
  (server) => {
    return Effect.promise(() => {
      return server.close();
    });
  },
).pipe(
  Effect.map((server) => {
    return Option.getOrThrow(Option.fromNullOr(server.resolvedUrls?.local[0]));
  }),
);

/**
 * An HTTP client that hands redirects back instead of following them.
 */
const MANUAL_REDIRECTS = FetchHttpClient.layer.pipe(
  Layer.provide(
    Layer.succeed(
      FetchHttpClient.RequestInit,
      FetchHttpClient.RequestInit.of({
        redirect: 'manual',
      }),
    ),
  ),
);

/**
 * Sends a request to the development server without following redirects.
 */
const send = (
  url: string,
  headers: {
    readonly [key: string]: string;
  } = {},
) => {
  return HttpClient.get(url, {
    headers,
  }).pipe(Effect.orDie);
};

/**
 * A header of a response, or the empty string when the response has none.
 */
const headerOf = (
  response: {
    readonly headers: Headers.Headers;
  },
  name: string,
) => {
  return Option.getOrElse(Headers.get(response.headers, name), Function.constant(''));
};

layer(MANUAL_REDIRECTS)('Local sign-in plugin', (it) => {
  it.effect('lets the application see a signed-in browser as the local account, without the sign-in cookie', () => {
    return Effect.gen(function* () {
      const base = yield* devServer;

      const response = yield* send(`${base}library`, {
        cookie: 'theme=dark; __sites_local_auth=1',
      });

      assert.strictEqual(headerOf(response, 'x-seen-user'), 'local_seedy');
      assert.strictEqual(headerOf(response, 'x-seen-raw-user'), 'true');
      assert.strictEqual(headerOf(response, 'x-seen-cookie'), 'theme=dark');
    });
  });

  it.effect('hides identity headers a signed-out client sends from the application', () => {
    return Effect.gen(function* () {
      const base = yield* devServer;

      const response = yield* send(`${base}library`, {
        'oai-authenticated-user-id': 'someone-else',
      });

      assert.strictEqual(headerOf(response, 'x-seen-user'), '');
      assert.strictEqual(headerOf(response, 'x-seen-raw-user'), 'false');
    });
  });

  it.effect('signs the browser in with a redirect and a sign-in cookie', () => {
    return Effect.gen(function* () {
      const base = yield* devServer;

      const response = yield* send(`${base}signin-with-chatgpt?return_to=/library`);

      assert.strictEqual(response.status, 302);
      assert.strictEqual(headerOf(response, 'location'), '/library');
      assert.strictEqual(headerOf(response, 'set-cookie'), '__sites_local_auth=1; Path=/; HttpOnly; SameSite=Lax');
      assert.strictEqual(headerOf(response, 'cache-control'), 'private, no-store');
    });
  });
});
