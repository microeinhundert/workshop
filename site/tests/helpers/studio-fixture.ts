import { type Console, Effect, type Metric, Option, String } from 'effect';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import type { Overrides } from '@/app/layer-overrides';
import { createApplication } from '@/app/worker';
import type { Environment } from '@/app/worker-environment';
import type { PreviewRenderer } from '@/features/results/model/preview-renderer';

import { type PollingClock, workerPollingClock } from './controlled-clock.ts';
import type { Fetcher } from './http-client-stub.ts';
import { freshMetricRegistry } from './metric-registry.ts';
import { png } from './png-images.ts';
import { recordedConsole } from './recorded-console.ts';
import { rpcClients } from './rpc-client.ts';
import { stubProvider, TEST_KEY } from './studio-network.ts';
import { toolCalls } from './tool-calls.ts';
import { scenarios } from './tool-scenarios.ts';
import { createGet, createSend, type Handler } from './worker-requests.ts';

/**
 * Per-test replacements for the fixture's defaults: the provider's result image and the Worker's ports.
 */
export interface StudioOptions {
  readonly pollingClock?: PollingClock;
  readonly previewRenderer?: PreviewRenderer;
  readonly random?: Overrides['random'];
  readonly result?: Uint8Array<ArrayBuffer>;
}

/**
 * Credential encryption key of the fixture environment.
 */
const ENCRYPTION_KEY = String.repeat(32)('ab');

/**
 * The platform services every test application owns: its console, outbound HTTP stub and metric registry.
 */
interface TestPlatform {
  readonly console: Console.Console;
  readonly fetch: Fetcher;
  readonly metrics: Metric.MetricRegistry;
}

/**
 * Port overrides for the options a test set; outbound HTTP always goes through the test's `fetch` stub.
 */
const createOverrides = (platform: TestPlatform, options: StudioOptions): Overrides => {
  const clock = Option.map(Option.fromUndefinedOr(options.pollingClock), workerPollingClock);

  return { clock: Option.getOrUndefined(clock), console: platform.console, fetch: platform.fetch, metricRegistry: platform.metrics, previewRenderer: options.previewRenderer, random: options.random };
};

/**
 * The deployed application over a test bucket, `fetch` stub and metric registry, with the requested port overrides.
 */
const createHandler = (bucket: MemoryBucket, platform: TestPlatform, options: StudioOptions): Handler => {
  const environment: Environment = { BUCKET: bucket, CREDENTIAL_ENCRYPTION_KEY: ENCRYPTION_KEY };
  const application = createApplication(createOverrides(platform, options));

  return (incoming) => {
    return application(incoming, environment);
  };
};

/**
 * Saves the fixture's BFL key for the signed-in user, as the connection page does.
 */
const createConnect = (rpc: ReturnType<typeof rpcClients>) => {
  return Effect.scoped(
    Effect.gen(function* () {
      const client = yield* rpc();

      return yield* client.Connect({ key: TEST_KEY });
    }),
  ).pipe(Effect.orDie, Effect.asVoid);
};

/**
 * Each test owns its storage, provider state, metric registry and automatically restored mocks.
 */
export const studio = Effect.fn('studio')(function* (options: StudioOptions = {}) {
  const recorded = yield* recordedConsole;
  const provider = stubProvider(options.result ?? png({ color: 32, width: 640 }));
  const bucket = new MemoryBucket();
  const metrics = freshMetricRegistry();
  const handler = createHandler(bucket, { console: recorded.console, fetch: provider.fetch, metrics }, options);
  const request = createSend(handler);
  const rpc = rpcClients(handler);
  const connect = createConnect(rpc);
  const tools = toolCalls(request);

  return {
    ...provider,
    ...tools,
    ...scenarios({ connect, state: provider.state, tool: tools.tool }),
    bucket,
    connect,
    everyLoggedLine: recorded.everyLoggedLine,
    get: createGet(request),
    loggedLines: recorded.loggedLines,
    metrics,
    request,
    rpc,
  };
});

/**
 * The Studio fixture one test owns.
 */
export type Studio = Effect.Success<ReturnType<typeof studio>>;
