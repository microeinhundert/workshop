import type { FetchStub } from '@studio/test-kit/fetch-stub.ts';
import { freshMetricRegistry } from '@studio/test-kit/metric-registry.ts';
import { png } from '@studio/test-kit/png-images.ts';
import { recordedConsole } from '@studio/test-kit/recorded-console.ts';
import { Console, Context, Effect, Layer, Metric, String } from 'effect';
import { FetchHttpClient } from 'effect/http';

import type { Environment } from '#src/app/worker-environment.ts';
import { type RpcClients, rpcClients } from '#tests/helpers/rpc-client.ts';
import { scopedApplication } from '#tests/helpers/scoped-application.ts';
import { type ScriptedBucket, scriptedBucket } from '#tests/helpers/scripted-bucket.ts';
import { type ProviderState, stubProvider, TEST_KEY } from '#tests/helpers/studio-network.ts';
import { toolCalls } from '#tests/helpers/tool-calls.ts';
import { scenarios } from '#tests/helpers/tool-scenarios.ts';
import { createGet, createSend, type Handler } from '#tests/helpers/worker-requests.ts';

/**
 * Credential encryption key of the fixture environment.
 */
const ENCRYPTION_KEY = String.repeat(32)('ab');

/**
 * Per-test replacements for the fixture's defaults: the provider's result image and layers for further services of
 * the Worker, such as `Layer.succeed(Clock.Clock, clock)`.
 */
export interface StudioOptions {
  readonly replacements?: Layer.Layer<never>;
  readonly result?: Uint8Array<ArrayBuffer>;
}

/**
 * The platform services every test application owns: its console, outbound HTTP stub and metric registry.
 */
interface TestPlatform {
  readonly console: Console.Console;
  readonly fetch: FetchStub;
  readonly metrics: Metric.MetricRegistry;
}

/**
 * The test's platform services in place of the deployed ones, then the replacements the test asked for; outbound
 * HTTP always goes through the test's `fetch` stub.
 */
const replacementLayer = (platform: TestPlatform, replacements: Layer.Layer<never>) => {
  return Layer.mergeAll(Layer.succeed(Console.Console, platform.console), Layer.succeed(FetchHttpClient.Fetch, platform.fetch.run), Layer.succeed(Metric.MetricRegistry, platform.metrics), replacements);
};

/**
 * The deployed application over a test bucket, `fetch` stub and metric registry, with the requested replacements,
 * disposed with the test's scope.
 */
const createHandler = Effect.fn('createHandler')(function* (bucket: ScriptedBucket, platform: TestPlatform, replacements: Layer.Layer<never>) {
  const environment: Environment = {
    BUCKET: bucket,
    CREDENTIAL_ENCRYPTION_KEY: ENCRYPTION_KEY,
  };

  const application = yield* scopedApplication(replacementLayer(platform, replacements));

  /**
   * Serves one fixture request with the fixture's Worker bindings.
   */
  const handler: Handler = (incoming) => {
    return application.fetch(incoming, environment);
  };

  return handler;
});

/**
 * Saves the fixture's BFL key for the signed-in user, as the connection page does.
 */
const createConnect = (rpc: RpcClients) => {
  return Effect.scoped(
    Effect.gen(function* () {
      const client = yield* rpc();

      return yield* client.Connect({
        key: TEST_KEY,
      });
    }),
  ).pipe(Effect.orDie, Effect.asVoid);
};

/**
 * The fixture provider's default result image.
 */
const defaultResult = () => {
  return png({
    color: 32,
    width: 640,
  });
};

/**
 * The request, RPC, tool and scenario clients of one fixture Worker, connected to the fixture provider's state.
 */
const workerClients = (handler: Handler, state: ProviderState) => {
  const request = createSend(handler);
  const rpc = rpcClients(handler);
  const connect = createConnect(rpc);
  const tools = toolCalls(request);

  return {
    ...tools,
    ...scenarios({
      connect,
      state,
      tool: tools.tool,
    }),
    connect,
    get: createGet(request),
    request,
    rpc,
  };
};

/**
 * Each test owns its storage, provider state, metric registry and automatically restored mocks.
 */
export const studio = Effect.fn('studio')(function* ({ replacements = Layer.empty, result }: StudioOptions = {}) {
  const recorded = yield* recordedConsole;
  const provider = stubProvider(result ?? defaultResult());
  const bucket = scriptedBucket();
  const metrics = freshMetricRegistry();

  const handler = yield* createHandler(
    bucket,
    {
      console: recorded.console,
      fetch: provider.fetch,
      metrics,
    },
    replacements,
  );

  return {
    ...provider,
    ...workerClients(handler, provider.state),
    bucket,
    everyLoggedLine: recorded.everyLoggedLine,
    loggedLines: recorded.loggedLines,
    metrics,
  };
});

/**
 * The Studio fixture as a service whose shape is what {@link studio} builds; suites that pass the fixture to helpers
 * name it through {@link Studio}.
 */
export class StudioFixture extends Context.Service<StudioFixture>()('@studio/site/tests/helpers/studio-fixture/StudioFixture', {
  make: studio,
}) {}

/**
 * The Studio fixture one test owns.
 */
export type Studio = (typeof StudioFixture)['Service'];
