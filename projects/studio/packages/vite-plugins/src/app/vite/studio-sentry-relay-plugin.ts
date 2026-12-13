import { NodeHttpClient } from '@effect/platform-node';
import { EnvHttpProxyAgent } from '@effect/platform-node/Undici';
import { Cause, Config, ConfigProvider, Deferred, Effect, Fiber, Function, MutableHashMap, MutableRef, Option, Redacted, Result } from 'effect';
import { HttpClient, type HttpServerError, Url } from 'effect/http';
import { loadEnv, type Plugin } from 'vite-plus';

import { LOOPBACK } from '#src/app/vite/loopback-server.ts';
import { sentryRelay } from '#src/app/vite/sentry-relay.ts';

/**
 * The variables the plugin reads, from the environment files and the process environment alike.
 */
const VARIABLES = ['SENTRY_DSN', 'HTTPS_PROXY', 'https_proxy'];

/**
 * The binding the Worker reads the relay DSN from, in the shape the Cloudflare plugin's `worker.env` takes.
 */
interface TextBinding {
  readonly type: 'text';
  readonly value: string;
}

/**
 * The bindings {@link studioSentryRelay}'s handle gives the Worker: the relay DSN while the relay runs, none otherwise.
 */
export interface SentryRelayBindings {
  readonly SENTRY_DSN?: TextBinding;
}

/**
 * Reads the variables a dev server sees in a mode from the environment files of a folder (none for `false`) and the
 * process environment.
 */
export type EnvironmentReader = (
  mode: string,
  envDir: false | string,
) => {
  readonly [name: string]: string;
};

/**
 * Options of {@link studioSentryRelay}: where the plugin reads `SENTRY_DSN` and the HTTPS proxy from, Vite's `loadEnv`
 * over {@link VARIABLES} by default.
 */
export interface StudioSentryRelayOptions {
  readonly readEnvironment?: EnvironmentReader;
}

/**
 * Vite's `loadEnv` over {@link VARIABLES}: the environment files of the folder for the mode, under the process
 * environment.
 */
const loadVariables: EnvironmentReader = (mode, envDir) => {
  return loadEnv(mode, envDir, VARIABLES);
};

/**
 * A relay this process runs: the fiber that serves it and the loopback port it listens on.
 */
interface RunningRelay {
  readonly fiber: Fiber.Fiber<never, HttpServerError.ServeError>;
  readonly port: number;
}

/**
 * The relay a dev server uses: the upstream origin it forwards to, its port and the DSN the Worker sends to instead.
 */
interface ActiveRelay {
  readonly dsn: Redacted.Redacted;
  readonly origin: string;
  readonly port: number;
}

/**
 * The relays this process runs, by upstream origin. A dev-server restart (a config edit, the `r` shortcut) loads the
 * config again before it closes the old server, so the new server keeps the running relay and its port, which the
 * Worker's DSN names.
 */
const RUNNING_RELAYS = MutableHashMap.empty<string, RunningRelay>();

/**
 * Whether the dev server needs the relay, and to which DSN: the parsed `SENTRY_DSN` when an HTTPS proxy is set (as
 * `HTTPS_PROXY` or `https_proxy`), none when either is unset or empty or the DSN is not a URL. Without a proxy the
 * Worker reaches Sentry itself.
 */
const configuredTarget = Effect.gen(function* () {
  const dsn = yield* Config.Redacted('SENTRY_DSN').pipe(Config.option);
  const upperProxy = yield* Config.Redacted('HTTPS_PROXY').pipe(Config.option);
  const lowerProxy = yield* Config.Redacted('https_proxy').pipe(Config.option);
  const proxy = Option.orElse(upperProxy, Function.constant(lowerProxy));

  if (Option.isNone(proxy)) {
    return Option.none();
  }

  return Option.flatMap(dsn, (value) => {
    return Result.getSuccess(Url.fromString(Redacted.value(value)));
  }).pipe(
    Option.map((url) => {
      return {
        proxy: proxy.value,
        url,
      };
    }),
  );
});

/**
 * {@link configuredTarget} over the variables of the environment files and the process environment.
 */
const sentryTarget = (environment: { readonly [name: string]: string }) => {
  return configuredTarget.pipe(
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromEnv({
        env: environment,
      }),
    ),
  );
};

/**
 * Undici's agent that sends through the HTTPS proxy, destroyed when the scope closes. The proxy URL, which may hold a
 * user and password, is unwrapped only here.
 */
const proxyAgent = (proxy: Redacted.Redacted) => {
  return Effect.acquireRelease(
    Effect.sync(() => {
      return new EnvHttpProxyAgent({
        httpsProxy: Redacted.value(proxy),
      });
    }),
    (agent) => {
      return Effect.tryPromise({
        catch: Cause.die,
        try: () => {
          return agent.destroy();
        },
      }).pipe(Effect.catch(Effect.failCause));
    },
  );
};

/**
 * Serves the relay to the upstream origin through the HTTPS proxy, completes `listening` with its port, and runs until
 * interrupted, which stops the relay and destroys the proxy agent.
 */
const serveRelay = Effect.fnUntraced(function* (origin: string, proxy: Redacted.Redacted, listening: Deferred.Deferred<number, HttpServerError.ServeError>) {
  const agent = yield* proxyAgent(proxy);
  const client = yield* NodeHttpClient.makeUndici.pipe(Effect.provideService(NodeHttpClient.Dispatcher, agent));
  const { port } = yield* sentryRelay(origin).pipe(Effect.provideService(HttpClient.HttpClient, client));

  yield* Deferred.succeed(listening, port);

  return yield* Effect.never;
}, Effect.scoped);

/**
 * Starts the relay to the upstream origin in a fiber of its own and returns it once it listens, with its port. The
 * fiber stops the relay when interrupted; a relay that cannot listen fails the dev server's config.
 */
const startRelay = Effect.fnUntraced(function* (origin: string, proxy: Redacted.Redacted) {
  const listening = yield* Deferred.make<number, HttpServerError.ServeError>();

  const fiber = yield* serveRelay(origin, proxy, listening).pipe(
    Effect.onError((cause) => {
      return Deferred.failCause(listening, cause);
    }),
    Effect.forkDetach,
  );

  const port = yield* Deferred.await(listening);

  return {
    fiber,
    port,
  };
});

/**
 * The relay to the DSN's origin, started unless this process already runs it, and the DSN that points the Worker at
 * it: the same key and project on the relay's loopback address, over HTTP.
 */
const activateRelay = Effect.fnUntraced(function* (url: URL, proxy: Redacted.Redacted) {
  const { origin } = url;
  const running = MutableHashMap.get(RUNNING_RELAYS, origin);
  const relay = Option.isSome(running) ? running.value : yield* startRelay(origin, proxy);

  MutableHashMap.set(RUNNING_RELAYS, origin, relay);

  const dsn = Url.setHost(Url.setProtocol(url, 'http:'), `${LOOPBACK}:${relay.port}`);

  return {
    dsn: Redacted.make(dsn.toString()),
    origin,
    port: relay.port,
  };
});

/**
 * Stops the relay to the origin and forgets it.
 */
const stopRelay = Effect.fnUntraced(function* (origin: string) {
  const running = MutableHashMap.get(RUNNING_RELAYS, origin);

  if (Option.isNone(running)) {
    return;
  }

  MutableHashMap.remove(RUNNING_RELAYS, origin);
  yield* Fiber.interrupt(running.value.fiber);
});

/**
 * The config hook: reads `SENTRY_DSN` and the HTTPS proxy from the environment files of the config's `envDir` (its
 * root by default) and the process environment, and starts or reuses the relay when both are set.
 */
const configHook = (active: MutableRef.MutableRef<Option.Option<ActiveRelay>>, readEnvironment: EnvironmentReader): NonNullable<Plugin['config']> => {
  return (userConfig, { mode }) => {
    return Effect.gen(function* () {
      const environment = readEnvironment(mode, userConfig.envDir ?? userConfig.root ?? '.');
      const target = yield* sentryTarget(environment);

      if (Option.isNone(target)) {
        MutableRef.set(active, Option.none());

        return;
      }

      const relay = yield* activateRelay(target.value.url, target.value.proxy);

      MutableRef.set(active, Option.some(relay));
    }).pipe(Effect.runPromise);
  };
};

/**
 * The closeServer hook: stops the relay when the dev server closes, and keeps it across a restart.
 */
const closeServerHook = (active: MutableRef.MutableRef<Option.Option<ActiveRelay>>): NonNullable<Plugin['closeServer']> => {
  return ({ reason }) => {
    return Effect.gen(function* () {
      const relay = MutableRef.get(active);

      if (reason === 'restart' || Option.isNone(relay)) {
        return;
      }

      MutableRef.set(active, Option.none());
      yield* stopRelay(relay.value.origin);
    }).pipe(Effect.runPromise);
  };
};

/**
 * The configureServer hook: logs the relay's address once the dev server has its logger, and never the DSN.
 */
const configureServerHook = (active: MutableRef.MutableRef<Option.Option<ActiveRelay>>): NonNullable<Plugin['configureServer']> => {
  return (server) => {
    const relay = MutableRef.get(active);

    if (Option.isNone(relay)) {
      return;
    }

    server.config.logger.info(`Sentry relay: the Worker sends its envelopes to http://${LOOPBACK}:${relay.value.port}, which forwards them through the HTTPS proxy.`);
  };
};

/**
 * Relays the Worker's Sentry envelopes under `vp dev` where workerd cannot send them: behind an HTTPS proxy, which
 * workerd's `fetch` ignores, as in a cloud session. Where `SENTRY_DSN` and an HTTPS proxy are both set, the plugin's
 * config hook starts a relay on a free loopback port that forwards every request to the DSN's origin through the proxy,
 * and `workerBindings()` gives the Worker a DSN that points at it, for the Cloudflare plugin's `config` callback, which
 * runs in that plugin's own config hook, after this one. The relay survives the dev server's restarts and stops when it
 * closes. It logs its port once, and never a DSN, a request or an envelope.
 */
export const studioSentryRelay = ({ readEnvironment = loadVariables }: StudioSentryRelayOptions = {}) => {
  const active = MutableRef.make(Option.none<ActiveRelay>());

  const plugin: Plugin = {
    apply: 'serve',
    closeServer: closeServerHook(active),
    config: configHook(active, readEnvironment),
    configureServer: configureServerHook(active),
    enforce: 'pre',
    name: 'studio-sentry-relay',
  };

  return {
    plugin,
    workerBindings: (): SentryRelayBindings => {
      return Option.match(MutableRef.get(active), {
        onNone: Function.constant({}),
        onSome: ({ dsn }) => {
          return {
            SENTRY_DSN: {
              type: 'text',
              value: Redacted.value(dsn),
            },
          };
        },
      });
    },
  };
};
