import { DevToolsServer } from '@effect/ui-devtools/node';
import { Cause, Deferred, Effect, Fiber, Function, Layer, MutableHashMap, Option, Record, Schema } from 'effect';
import type { HttpServerError } from 'effect/http';
import type { Plugin, ResolvedConfig, ViteDevServer } from 'vite-plus';

/**
 * The expression the Worker and the browser bundle read whether the Effect UI DevTools run from: `'true'` under
 * `vp dev` with the DevTools on, `'false'` in every other run, so a build folds every DevTools branch away. A string,
 * since Vitest serves `import.meta.env` values as strings.
 */
const DEVTOOLS = 'import.meta.env.STUDIO_DEVTOOLS';

/**
 * The expression the Worker and the browser bundle read the DevTools server's URL from, in every run.
 */
const DEVTOOLS_SERVER = 'import.meta.env.STUDIO_DEVTOOLS_SERVER';

/**
 * Options of {@link studioDevToolsPlugin}: whether the DevTools run under `vp dev`, and the port of their server,
 * `DevToolsServer.defaultPort` by default.
 */
interface StudioDevToolsOptions {
  readonly enabled: boolean;
  readonly port?: number;
}

/**
 * Encodes the defines' values as JSON literals, which are also valid JavaScript source.
 */
const encodeDefines = Schema.encodeEffect(
  Schema.Struct({
    devTools: Schema.fromJsonString(Schema.String),
    server: Schema.fromJsonString(Schema.String),
  }),
);

/**
 * The defines of a run: whether the DevTools run, which they do under `vp dev` only, and the server's URL.
 */
const devToolsDefines = Effect.fnUntraced(function* (running: boolean, port: number | undefined) {
  const { devTools, server } = yield* encodeDefines({
    devTools: `${running}`,
    server: DevToolsServer.url({
      port,
    }),
  });

  return Record.fromEntries([
    [DEVTOOLS, devTools],
    [DEVTOOLS_SERVER, server],
  ]);
});

/**
 * The DevTools defines a resolved config carries, for the browser build that ignores the project config; a config
 * without them, such as a test's, leaves the DevTools off.
 */
export const devToolsDefinesOf = (config: Pick<ResolvedConfig, 'define'>) => {
  const define = config.define ?? {};

  return Record.fromEntries([
    [DEVTOOLS, Option.getOrElse(Record.get(define, DEVTOOLS), Function.constant('"false"'))],
    [DEVTOOLS_SERVER, Option.getOrElse(Record.get(define, DEVTOOLS_SERVER), Function.constant('""'))],
  ]);
};

/**
 * Sets the DevTools defines for every run, Vitest's included.
 */
const definesPlugin = ({ enabled, port }: StudioDevToolsOptions): Plugin => {
  return {
    config: (_config, { command }) => {
      return devToolsDefines(enabled && command === 'serve', port).pipe(
        Effect.map((define) => {
          return {
            define,
          };
        }),
        Effect.runPromise,
      );
    },
    name: 'studio-dev-tools-defines',
  };
};

/**
 * Starts the DevTools server, and its MCP endpoint, in a fiber of its own, logs their URLs once it listens and returns
 * the fiber, which stops the server when interrupted. A port it cannot bind, such as one another checkout's dev server
 * holds, fails it: the pages the dev server serves log to the URL the defines name, which would then reach the other
 * server.
 */
const startServer = Effect.fnUntraced(function* (server: ViteDevServer, port: number | undefined) {
  const url = DevToolsServer.url({
    port,
  });

  const bound = yield* Deferred.make<void, HttpServerError.ServeError>();

  const fiber = yield* Layer.build(
    DevToolsServer.layer({
      port,
    }),
  ).pipe(
    Effect.andThen(Deferred.succeed(bound, undefined)),
    Effect.andThen(Effect.never),
    Effect.scoped,
    Effect.onError((cause) => {
      return Deferred.failCause(bound, cause);
    }),
    Effect.forkDetach,
  );

  yield* Deferred.await(bound).pipe(
    Effect.tapCause((cause) => {
      return Effect.sync(() => {
        server.config.logger.error(`Effect UI DevTools could not start on ${url}; stop the dev server holding its port, or run with STUDIO_DEVTOOLS=false.\n${Cause.pretty(cause)}`);
      });
    }),
  );
  server.config.logger.info(`Effect UI DevTools: ${url}`);
  server.config.logger.info(`Effect UI DevTools MCP server: ${url}/mcp`);

  return fiber;
});

/**
 * The DevTools servers this process runs, by port. A dev-server restart (a config edit, the `r` shortcut) creates the
 * new server, running its `configureServer`, before it closes the old one, so the new server keeps the running
 * DevTools server instead of failing on the port the old one still holds.
 */
const RUNNING_SERVERS = MutableHashMap.empty<number, Fiber.Fiber<never, HttpServerError.ServeError>>();

/**
 * Runs the DevTools server beside the dev server ({@link startServer}), failing the dev server when it cannot start,
 * keeps it across the dev server's restarts ({@link RUNNING_SERVERS}) and stops it, awaiting its close, when the dev
 * server closes (`closeServer`, which `server.close()` runs whether or not the dev server listened). Only the server:
 * the package plugin's overlay and hot reload inject into the HTML pages Vite serves, and the Worker renders the Site's
 * pages from a browser bundle it embeds.
 */
const serverPlugin = ({ port = DevToolsServer.defaultPort }: StudioDevToolsOptions): Plugin => {
  return {
    apply: 'serve',
    closeServer: ({ reason }) => {
      return Effect.gen(function* () {
        const running = MutableHashMap.get(RUNNING_SERVERS, port);

        if (reason === 'restart' || Option.isNone(running)) {
          return;
        }

        MutableHashMap.remove(RUNNING_SERVERS, port);
        yield* Fiber.interrupt(running.value);
      }).pipe(Effect.runPromise);
    },
    configureServer: (server) => {
      return Effect.gen(function* () {
        if (MutableHashMap.has(RUNNING_SERVERS, port)) {
          return;
        }

        const fiber = yield* startServer(server, port);

        MutableHashMap.set(RUNNING_SERVERS, port, fiber);
      }).pipe(Effect.runPromise);
    },
    name: 'studio-dev-tools-server',
  };
};

/**
 * The Effect UI DevTools under `vp dev`: the DevTools server, whose MCP endpoint agents read and control the app
 * through, and the defines that turn on the Worker's DevTools page policy and the hydrate program's overlay. With the
 * DevTools off, as Vitest and browser testing run, only the defines remain, saying so.
 */
export const studioDevToolsPlugin = (options: StudioDevToolsOptions): readonly Plugin[] => {
  if (!options.enabled) {
    return [definesPlugin(options)];
  }

  return [definesPlugin(options), serverPlugin(options)];
};
