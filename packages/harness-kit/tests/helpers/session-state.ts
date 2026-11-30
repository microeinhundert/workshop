import { NodeServices } from '@effect/platform-node';
import { ConfigProvider, Effect, Layer } from 'effect';
import { Digest } from 'effect/crypto';
import { HttpClient, HttpClientError } from 'effect/http';

import { adapterLayer } from '#src/features/config/lib/adapter-layers.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';

/**
 * An HTTP client that fails every request as a network failure, so no test reaches the network; a test of the Jira
 * tracker provides its recorded client in its place.
 */
const OFFLINE_HTTP_CLIENT = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request) => {
    return Effect.fail(
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.TransportError({
          description: 'tests make no network requests',
          request,
        }),
      }),
    );
  }),
);

/**
 * The session state on Node's file system, with the services it runs on beside it, an offline HTTP client and the
 * adapters of a configuration that names none (every `Forge` and `Tracker` call fails as unconfigured), so a
 * constructor's rule finds every `ConstructorServices`, for a suite's `layer`.
 */
export const SESSION_STATE_LAYER = Layer.merge(SessionState.layerNoDeps, adapterLayer([])).pipe(Layer.provideMerge(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto, OFFLINE_HTTP_CLIENT)));

/**
 * Runs an effect in an environment of the given variables only, so `CLAUDE_PROJECT_DIR` and `TMPDIR` are what the test
 * sets.
 */
export const withEnvironment = (env: { readonly [Name in string]: string }) => {
  return Effect.provideService(
    ConfigProvider.ConfigProvider,
    ConfigProvider.fromEnv({
      env,
    }),
  );
};
