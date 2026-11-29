import { NodeHttpClient, NodeServices, NodeSocketServer } from '@effect/platform-node';
import { DevToolsServer } from '@effect/ui-devtools/node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function, Layer, Predicate, Schema } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';
import { NetAddress } from 'effect/net';
import { createServer, type Plugin, resolveConfig } from 'vite-plus';

import { devToolsDefinesOf, studioDevTools } from '#src/app/vite/studio-devtools.ts';

/**
 * The define the Worker and the browser bundle read whether the DevTools run from.
 */
const DEVTOOLS = 'import.meta.env.STUDIO_DEVTOOLS';

/**
 * The define the Worker and the browser bundle read the DevTools server's URL from.
 */
const DEVTOOLS_SERVER = 'import.meta.env.STUDIO_DEVTOOLS_SERVER';

/**
 * Encodes one value as a JSON literal, which is also valid JavaScript source.
 */
const encodeText = Schema.encodeEffect(Schema.fromJsonString(Schema.String));

/**
 * Resolves the config of a project with the DevTools plugins under a Vite command, without starting a server, so
 * `configureServer` never runs.
 */
const resolvedDefines = (enabled: boolean, command: 'build' | 'serve') => {
  return Effect.promise(() => {
    return resolveConfig(
      {
        configFile: false,
        logLevel: 'silent',
        plugins: [
          ...studioDevTools({
            enabled,
          }),
        ],
      },
      command,
    );
  }).pipe(
    Effect.map((config) => {
      return config.define;
    }),
  );
};

/**
 * A loopback port a listener holds until the test's scope closes, as another checkout's dev server holds one.
 */
const heldPort = Effect.gen(function* () {
  const listener = yield* NodeSocketServer.make({
    host: '127.0.0.1',
    port: 0,
  });

  if (!NetAddress.isInetAddress(listener.address)) {
    return yield* Effect.die('A TCP listener has an internet address.');
  }

  return listener.address.port;
});

/**
 * A loopback port nothing listens on when this returns: held, then released.
 */
const freePort = Effect.scoped(heldPort);

/**
 * A dev server that failed to start, and whether Vite rejected with the DevTools server's failure to listen.
 */
class DevServerFailed extends Schema.TaggedError<
  DevServerFailed,
  {
    readonly brand: unique symbol;
  }
>()('DevServerFailed', {
  serveError: Schema.Boolean,
}) {}

/**
 * Creates, without listening, a dev server whose DevTools server uses the given port; a rejection fails it with
 * {@link DevServerFailed}.
 */
const createdDevServer = (port: number) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return DevServerFailed.make({
        serveError: Predicate.isTagged(cause, 'ServeError'),
      });
    },
    try: () => {
      return createServer({
        configFile: false,
        logLevel: 'silent',
        plugins: [
          ...studioDevTools({
            enabled: true,
            port,
          }),
        ],
        server: {
          ws: false,
        },
      });
    },
  });
};

/**
 * {@link createdDevServer}, closed when the test's scope closes if the test has not closed it (closing twice is a
 * no-op).
 */
const devServer = (port: number) => {
  return Effect.acquireRelease(createdDevServer(port), (server) => {
    return Effect.promise(() => {
      return server.close();
    });
  });
};

/**
 * Whether the DevTools server of the given port answers its page.
 */
const answers = (port: number) => {
  return HttpClient.get(
    DevToolsServer.url({
      port,
    }),
  ).pipe(
    Effect.map(
      HttpClientResponse.matchStatus({
        '2xx': Function.constTrue,
        orElse: Function.constFalse,
      }),
    ),
    Effect.orElseSucceed(Function.constFalse),
  );
};

/**
 * The names of plugins.
 */
const namesOf = (plugins: readonly Plugin[]) => {
  return Array.map(plugins, ({ name }) => {
    return name;
  });
};

layer(Layer.mergeAll(NodeServices.layer, NodeHttpClient.layerUndici))('Studio DevTools plugin', (it) => {
  it.effect('turns the DevTools on and defines the server URL under serve when enabled', () => {
    return Effect.gen(function* () {
      const define = yield* resolvedDefines(true, 'serve');

      assert.strictEqual(define?.[DEVTOOLS], '"true"');
      const server = yield* encodeText(DevToolsServer.url());

      assert.strictEqual(define?.[DEVTOOLS_SERVER], server);
    });
  });

  it.effect('turns the DevTools off under build even when enabled', () => {
    return Effect.gen(function* () {
      const define = yield* resolvedDefines(true, 'build');

      assert.strictEqual(define?.[DEVTOOLS], '"false"');
      const server = yield* encodeText(DevToolsServer.url());

      assert.strictEqual(define?.[DEVTOOLS_SERVER], server);
    });
  });

  it.effect('turns the DevTools off under serve when disabled', () => {
    return Effect.gen(function* () {
      const define = yield* resolvedDefines(false, 'serve');

      assert.strictEqual(define?.[DEVTOOLS], '"false"');
    });
  });

  it.effect('contributes only the defines plugin when disabled', () => {
    return Effect.sync(() => {
      assert.deepStrictEqual(
        namesOf(
          studioDevTools({
            enabled: false,
          }),
        ),
        ['studio-devtools-defines'],
      );
    });
  });

  it.effect('adds the DevTools server plugin, applied under serve only, when enabled', () => {
    return Effect.sync(() => {
      const plugins = studioDevTools({
        enabled: true,
      });

      assert.strictEqual(plugins.length, 2);
      assert.strictEqual(plugins[0]?.name, 'studio-devtools-defines');
      assert.notStrictEqual(plugins[1]?.name, 'studio-devtools-defines');
      assert.strictEqual(plugins[1]?.apply, 'serve');
    });
  });

  it.effect('reads the DevTools defines of a config, ignoring its other keys', () => {
    return Effect.sync(() => {
      const defines = devToolsDefinesOf({
        define: {
          [DEVTOOLS]: '"true"',
          [DEVTOOLS_SERVER]: '"http://127.0.0.1:1"',
          'import.meta.env.OTHER': '"x"',
        },
      });

      assert.deepStrictEqual(defines, {
        [DEVTOOLS]: '"true"',
        [DEVTOOLS_SERVER]: '"http://127.0.0.1:1"',
      });
    });
  });

  it.effect('leaves the DevTools off for a config without defines', () => {
    return Effect.sync(() => {
      assert.deepStrictEqual(devToolsDefinesOf({}), {
        [DEVTOOLS]: '"false"',
        [DEVTOOLS_SERVER]: '""',
      });
    });
  });

  it.effect('serves the DevTools server on its port until the dev server closes', () => {
    return Effect.gen(function* () {
      const port = yield* freePort;
      const server = yield* devServer(port);
      const served = yield* answers(port);

      assert.isTrue(served);
      yield* Effect.promise(() => {
        return server.close();
      });
      const stopped = yield* answers(port);

      assert.isFalse(stopped);
    });
  });

  it.effect('keeps the DevTools server across a restart of the dev server', () => {
    return Effect.gen(function* () {
      const port = yield* freePort;
      const server = yield* devServer(port);
      const config = server.config;

      yield* Effect.promise(() => {
        return server.restart();
      });
      const served = yield* answers(port);

      assert.notStrictEqual(server.config, config, 'Vite logs a failed restart and keeps the old server');
      assert.isTrue(served);
      yield* Effect.promise(() => {
        return server.close();
      });
      const stopped = yield* answers(port);

      assert.isFalse(stopped);
    });
  });

  it.effect('fails the dev server when the DevTools port is taken', () => {
    return Effect.gen(function* () {
      const port = yield* heldPort;
      const failure = yield* createdDevServer(port).pipe(Effect.flip);

      assert.isTrue(failure.serveError);
    });
  });
});
