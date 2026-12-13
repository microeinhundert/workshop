import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Function, Layer, Path, Queue, Result } from 'effect';
import { HttpClient, HttpClientRequest, HttpClientResponse, Url } from 'effect/http';
import { createServer } from 'vite-plus';

import { type EnvironmentReader, type SentryRelayBindings, studioSentryRelay, type StudioSentryRelayOptions } from '#src/app/vite/studio-sentry-relay-plugin.ts';
import { sentryUpstream } from '#tests/helpers/sentry-upstream.ts';

/**
 * The public key of the DSNs the tests set.
 */
const PUBLIC_KEY = 'publickey';

/**
 * The project id of the DSNs the tests set.
 */
const PROJECT_ID = '42';

/**
 * A proxy URL the relay is told of; the upstream is plain HTTP, which the HTTPS proxy does not carry.
 */
const PROXY = 'http://127.0.0.1:9';

/**
 * A DSN with {@link PUBLIC_KEY} and {@link PROJECT_ID} on the given origin.
 */
const dsnOn = (origin: string) => {
  return Url.setUsername(Result.getOrThrow(Url.fromString(`${origin}/${PROJECT_ID}`)), PUBLIC_KEY).toString();
};

/**
 * The relay DSN a handle gives the Worker, parsed; a placeholder when it gives none.
 */
const relayDsn = (bindings: SentryRelayBindings) => {
  return Result.getOrThrow(Url.fromString(bindings.SENTRY_DSN?.value ?? 'http://missing.invalid/0'));
};

/**
 * An environment reader that gives every dev server the same variables, whatever its mode and folder.
 */
const scriptedEnvironment = (variables: { readonly [name: string]: string }): EnvironmentReader => {
  return Function.constant(variables);
};

/**
 * A dev server with the relay plugin, created without listening, closed when the test's scope closes if the test has
 * not closed it (closing twice is a no-op), and the relay's handle.
 */
const devServer = Effect.fnUntraced(function* (options: StudioSentryRelayOptions, envDir: false | string = false) {
  const relay = studioSentryRelay(options);

  const server = yield* Effect.acquireRelease(
    Effect.promise(() => {
      return createServer({
        configFile: false,
        envDir,
        logLevel: 'silent',
        plugins: [relay.plugin],
        server: {
          ws: false,
        },
      });
    }),
    (created) => {
      return Effect.promise(() => {
        return created.close();
      });
    },
  );

  return {
    relay,
    server,
  };
});

/**
 * The envelope URL of the relay DSN a handle gives the Worker.
 */
const envelopeUrl = (bindings: SentryRelayBindings) => {
  const dsn = relayDsn(bindings);

  return `${dsn.protocol}//${dsn.host}/api${dsn.pathname}/envelope/`;
};

/**
 * Whether a POST to the URL is answered at all.
 */
const answers = (url: string) => {
  return HttpClientRequest.post(url).pipe(
    HttpClient.execute,
    Effect.map(
      HttpClientResponse.matchStatus({
        orElse: Function.constTrue,
      }),
    ),
    Effect.orElseSucceed(Function.constFalse),
  );
};

layer(Layer.mergeAll(NodeServices.layer, NodeHttpClient.layerUndici))('Studio Sentry relay plugin', (it) => {
  it.effect('gives the Worker a DSN pointing at a loopback relay, keeping its key and project', () => {
    return Effect.gen(function* () {
      const upstream = yield* sentryUpstream;

      const { relay } = yield* devServer({
        readEnvironment: scriptedEnvironment({
          HTTPS_PROXY: PROXY,
          SENTRY_DSN: dsnOn(upstream.origin),
        }),
      });

      const dsn = relayDsn(relay.workerBindings());

      assert.strictEqual(relay.workerBindings().SENTRY_DSN?.type, 'text');
      assert.strictEqual(dsn.protocol, 'http:');
      assert.strictEqual(dsn.hostname, '127.0.0.1');
      assert.notStrictEqual(dsn.origin, upstream.origin);
      assert.strictEqual(dsn.username, PUBLIC_KEY);
      assert.strictEqual(dsn.pathname, `/${PROJECT_ID}`);
    });
  });

  it.effect("relays an envelope posted to the Worker's DSN to the DSN's own origin", () => {
    return Effect.gen(function* () {
      const upstream = yield* sentryUpstream;

      const { relay } = yield* devServer({
        readEnvironment: scriptedEnvironment({
          HTTPS_PROXY: PROXY,
          SENTRY_DSN: dsnOn(upstream.origin),
        }),
      });

      yield* HttpClientRequest.post(envelopeUrl(relay.workerBindings())).pipe(HttpClientRequest.bodyText('{}'), HttpClient.execute);
      const received = yield* Queue.take(upstream.received);

      assert.strictEqual(received.url, `/api/${PROJECT_ID}/envelope/`);
    });
  });

  it.effect('keeps the Worker on its own DSN without an HTTPS proxy', () => {
    return Effect.gen(function* () {
      const { relay } = yield* devServer({
        readEnvironment: scriptedEnvironment({
          SENTRY_DSN: `http://${PUBLIC_KEY}@127.0.0.1:1/${PROJECT_ID}`,
        }),
      });

      assert.deepStrictEqual(relay.workerBindings(), {});
    });
  });

  it.effect('starts no relay without a DSN', () => {
    return Effect.gen(function* () {
      const { relay } = yield* devServer({
        readEnvironment: scriptedEnvironment({
          HTTPS_PROXY: PROXY,
        }),
      });

      assert.deepStrictEqual(relay.workerBindings(), {});
    });
  });

  it.effect('starts no relay for a DSN that is not a URL', () => {
    return Effect.gen(function* () {
      const { relay } = yield* devServer({
        readEnvironment: scriptedEnvironment({
          HTTPS_PROXY: PROXY,
          SENTRY_DSN: 'not a dsn',
        }),
      });

      assert.deepStrictEqual(relay.workerBindings(), {});
    });
  });

  it.effect('reads the DSN and the HTTPS proxy from the environment files by default', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const envDir = yield* fileSystem.makeTempDirectoryScoped();
      const upstream = yield* sentryUpstream;

      yield* fileSystem.writeFileString(path.join(envDir, '.env'), `SENTRY_DSN=${dsnOn(upstream.origin)}\nHTTPS_PROXY=${PROXY}\n`);
      const { relay } = yield* devServer({}, envDir);

      assert.strictEqual(relay.workerBindings().SENTRY_DSN?.type, 'text');
    });
  });

  it.effect('applies under serve only', () => {
    return Effect.sync(() => {
      assert.strictEqual(studioSentryRelay().plugin.apply, 'serve');
    });
  });

  it.effect('keeps the relay across a restart of the dev server and stops it when the dev server closes', () => {
    return Effect.gen(function* () {
      const upstream = yield* sentryUpstream;

      const { relay, server } = yield* devServer({
        readEnvironment: scriptedEnvironment({
          HTTPS_PROXY: PROXY,
          SENTRY_DSN: dsnOn(upstream.origin),
        }),
      });

      const url = envelopeUrl(relay.workerBindings());

      yield* Effect.promise(() => {
        return server.restart();
      });

      const urlAfterRestart = envelopeUrl(relay.workerBindings());
      const answeredAfterRestart = yield* answers(url);

      yield* Effect.promise(() => {
        return server.close();
      });
      const answeredAfterClose = yield* answers(url);

      assert.strictEqual(urlAfterRestart, url);
      assert.isTrue(answeredAfterRestart);
      assert.isFalse(answeredAfterClose);
    });
  });
});
