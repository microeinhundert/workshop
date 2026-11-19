import { Effect, type Metric, Option, String } from 'effect';
import { vi } from 'vite-plus/test';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import type { Overrides } from '@/app/layer-overrides';
import { createApplication } from '@/app/worker';
import type { Environment } from '@/app/worker-environment';
import type { PreviewRenderer } from '@/features/results/model/preview-renderer';

import { type PollingClock, workerPollingClock } from './controlled-clock.ts';
import { png } from './images.ts';
import { rpcClients } from './rpc-client.ts';
import { scenarios } from './scenarios.ts';
import { stubProvider, TEST_KEY } from './studio-network.ts';
import { toolCalls } from './tool-calls.ts';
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
 * Silences the Worker's structured logs while keeping them inspectable through `vi.spyOn(console, level)`.
 */
const silenceConsole = Effect.sync(() => {
  for (const level of ['info', 'warn'] as const) {
    vi.spyOn(console, level).mockReturnValue(undefined);
  }
});

/**
 * The platform services every test application owns: its outbound HTTP stub and its metric registry.
 */
interface TestPlatform {
  readonly fetch: typeof globalThis.fetch;
  readonly metrics: Metric.MetricRegistry;
}

/**
 * Port overrides for the options a test set; outbound HTTP always goes through the test's `fetch` stub.
 */
const createOverrides = (platform: TestPlatform, options: StudioOptions): Overrides => {
  const clock = Option.map(Option.fromUndefinedOr(options.pollingClock), workerPollingClock);

  return { clock: Option.getOrUndefined(clock), fetch: platform.fetch, metricRegistry: platform.metrics, previewRenderer: options.previewRenderer, random: options.random };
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
  yield* silenceConsole;
  const provider = stubProvider(options.result ?? png({ color: 32, width: 640 }));
  const bucket = new MemoryBucket();
  const metrics: Metric.MetricRegistry = new Map();
  const handler = createHandler(bucket, { fetch: provider.fetch, metrics }, options);
  const request = createSend(handler);
  const rpc = rpcClients(handler);
  const connect = createConnect(rpc);
  const tools = toolCalls(request);

  return { ...provider, ...tools, ...scenarios({ connect, state: provider.state, tool: tools.tool }), bucket, connect, get: createGet(request), metrics, request, rpc };
});

/**
 * The Studio fixture one test owns.
 */
export type Studio = Effect.Success<ReturnType<typeof studio>>;
