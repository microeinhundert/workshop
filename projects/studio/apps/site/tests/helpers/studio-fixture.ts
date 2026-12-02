import type { FetchStub } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { freshMetricRegistry } from '@microeinhundert/test-kit/features/logs/lib/metric-registry.ts';
import { recordedConsole } from '@microeinhundert/test-kit/features/logs/lib/recorded-console.ts';
import { Console, Context, Effect, Layer, Metric, pipe, Redacted, String } from 'effect';
import { FetchHttpClient } from 'effect/http';

import type { StudioDatabase } from '#src/app/request-database.ts';
import type { Environment } from '#src/app/worker-environment.ts';
import { recordingExecutionContext } from '#tests/helpers/execution-context.ts';
import { memoryDatabase, migratedDatabase, openingDatabase } from '#tests/helpers/memory-database.ts';
import { type RpcClients, rpcClients } from '#tests/helpers/rpc-client.ts';
import { scopedApplication } from '#tests/helpers/scoped-application.ts';
import { scriptedBucket } from '#tests/helpers/scripted-bucket.ts';
import { type ProviderState, stubProvider, TEST_KEY } from '#tests/helpers/studio-network.ts';
import { toolCalls } from '#tests/helpers/tool-calls.ts';
import { scenarios } from '#tests/helpers/tool-scenarios.ts';
import { createGet, createHead, createSend, type Handler } from '#tests/helpers/worker-requests.ts';

/**
 * Credential encryption key of the fixture environment.
 */
const ENCRYPTION_KEY = pipe('ab', String.repeat(32));

/**
 * Migration token of the fixture environment, which the operator endpoints require.
 */
export const MIGRATION_TOKEN = 'test-migration-token';

/**
 * Per-test replacements for the fixture's defaults: whether the database starts migrated (it does unless a test
 * says otherwise), the configured migration token (`MIGRATION_TOKEN` unless a test says otherwise), further Worker
 * bindings and settings such as `FLICKR_API_KEY`, the provider's result image and layers for further services of the
 * Worker, such as `Layer.succeed(Clock.Clock, clock)`.
 */
export interface StudioOptions {
  readonly bindings?: Partial<Environment>;
  readonly isMigrated?: boolean;
  readonly migrationToken?: string;
  readonly replacements?: Layer.Layer<never>;
  readonly result?: Uint8Array<ArrayBuffer>;
}

/**
 * The platform services every test application owns: its console, database, outbound HTTP stub and metric registry.
 */
interface TestPlatform {
  readonly console: Console.Console;
  readonly database: StudioDatabase;
  readonly fetch: FetchStub;
  readonly metrics: Metric.MetricRegistry;
}

/**
 * The test's platform services in place of the deployed ones, then the replacements the test asked for; outbound
 * HTTP always goes through the test's `fetch` stub, and every request opens the test's migrated in-memory database.
 */
const replacementLayer = (platform: TestPlatform, replacements: Layer.Layer<never>) => {
  return Layer.mergeAll(Layer.succeed(Console.Console, platform.console), Layer.succeed(FetchHttpClient.Fetch, platform.fetch.run), Layer.succeed(Metric.MetricRegistry, platform.metrics), openingDatabase(platform.database), replacements);
};

/**
 * The deployed application on the test's Worker bindings, `fetch` stub and metric registry, with the requested
 * replacements, disposed with the test's scope.
 */
const createHandler = Effect.fn('createHandler')(function* (environment: Environment, platform: TestPlatform, replacements: Layer.Layer<never>) {
  const application = yield* scopedApplication(replacementLayer(platform, replacements));
  const executionContext = recordingExecutionContext();

  /**
   * Serves one fixture request with the fixture's Worker bindings.
   */
  const handler: Handler = (incoming) => {
    return application.fetch(incoming, environment, executionContext);
  };

  return {
    executionContext,
    handler,
  };
});

/**
 * Saves the fixture's BFL key for the signed-in user, as the connection page does.
 */
const createConnect = (rpc: RpcClients) => {
  return Effect.scoped(
    Effect.gen(function* () {
      const client = yield* rpc();

      return yield* client.Connect({
        key: Redacted.make(TEST_KEY),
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
    head: createHead(request),
    request,
    rpc,
  };
};

/**
 * The Worker bindings of the fixture: its bucket, credential encryption key and the configured migration token, and the
 * further bindings a test asked for.
 */
const fixtureEnvironment = (bucket: Environment['BUCKET'], migrationToken: string, bindings: Partial<Environment>): Environment => {
  return {
    BUCKET: bucket,
    CREDENTIAL_ENCRYPTION_KEY: ENCRYPTION_KEY,
    MIGRATION_TOKEN: migrationToken,
    ...bindings,
  };
};

/**
 * Each test owns its storage, provider state, metric registry and automatically restored mocks.
 *
 * The Worker under it runs on the real clock, whatever clock the test runs on: `it.effect` runs the test on `TestClock`,
 * which starts in 1970, so a test whose helper needs the Worker's date (`recentSnapshot`, a capture window) runs under
 * `it.live`, or passes a `Clock` of its own in `replacements`.
 */
export const studio = Effect.fn('studio')(function* ({ bindings = {}, isMigrated = true, migrationToken = MIGRATION_TOKEN, replacements = Layer.empty, result }: StudioOptions = {}) {
  const recorded = yield* recordedConsole;
  const provider = stubProvider(result ?? defaultResult());
  const bucket = scriptedBucket();
  const metrics = freshMetricRegistry();
  const database = yield* isMigrated ? migratedDatabase : memoryDatabase;

  const { executionContext, handler } = yield* createHandler(
    fixtureEnvironment(bucket, migrationToken, bindings),
    {
      console: recorded.console,
      database,
      fetch: provider.fetch,
      metrics,
    },
    replacements,
  );

  return {
    ...provider,
    ...workerClients(handler, provider.state),
    bucket,
    database,
    everyLoggedLine: recorded.everyLoggedLine,
    executionContext,
    loggedLines: recorded.loggedLines,
    metrics,
  };
});

/**
 * The Studio fixture as a service whose shape is what {@link studio} builds; suites that pass the fixture to helpers
 * name it through {@link Studio}.
 */
export class StudioFixture extends Context.Service<StudioFixture>()('@microeinhundert/studio-site/tests/helpers/studio-fixture/StudioFixture', {
  make: studio,
}) {}

/**
 * The Studio fixture one test owns.
 */
export type Studio = (typeof StudioFixture)['Service'];
