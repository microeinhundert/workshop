import { Clock, ConfigProvider, Context, Effect, ErrorReporter, Function, Layer, Logger, ManagedRuntime, Metric, Option, Scheduler } from 'effect';
import { Aead, SecureRandom } from 'effect/crypto';
import { FetchHttpClient, HttpRouter } from 'effect/http';
import { assetVersion, browserBoot, browserFiles, browserScript, stylesheet } from 'studio:assets';

import { defectReporter } from '@/app/http/defect-response';
import type { EffectBoundary } from '@/app/http/effect-boundary';
import { serveStudio } from '@/app/http/studio-router';
import { mcpRoutes } from '@/app/mcp/mcp-server';
import { type Environment, r2UserData } from '@/app/r2-storage';
import { rpcRoutes } from '@/app/rpc/rpc-server';
import { studioLayer } from '@/app/studio-layer';
import { UserData } from '@/app/studio-service';
import { Viewer } from '@/app/views/viewer';
import { measuredKeyVerifier } from '@/features/connections/lib/measured-key-verifier';
import { ConnectionEvents, ConnectionEventSchema } from '@/features/connections/model/connection-events';
import { KeyVerification } from '@/features/connections/model/key-verification';
import { ChatImageSource } from '@/features/drafts/api/chat-image-source';
import { BflImageGenerator } from '@/features/generations/api/bfl-generator';
import { measuredGenerator } from '@/features/generations/lib/measured-generator';
import { GenerationEvents, GenerationEventSchema } from '@/features/generations/model/generation-events';
import { Generator } from '@/features/generations/model/image-generator';
import { ImagePreviewRenderer } from '@/features/results/api/image-preview-renderer';
import { PreviewImages, type PreviewRenderer } from '@/features/results/model/preview-renderer';
import { loggedDomainEvents } from '@/shared/lib/domain-event-bus';
import { Attachments, type ChatImages } from '@/shared/model/chat-images';

/**
 * Platform services and adapters a test may replace instead of the deployed defaults.
 */
export interface Overrides {
  readonly chatImages?: ChatImages | undefined;
  readonly clock?: Clock.Clock | undefined;
  readonly fetch?: typeof globalThis.fetch | undefined;
  readonly metricRegistry?: Metric.MetricRegistry | undefined;
  readonly previewRenderer?: PreviewRenderer | undefined;
  readonly random?: SecureRandom.SecureRandom['Service'] | undefined;
}

/**
 * The crypto services the credential vaults of every request seal keys with.
 */
const VAULT_CRYPTO = Effect.gen(function* () {
  const aead = yield* Aead.Aead;
  const random = yield* SecureRandom.SecureRandom;

  return { aead, random };
});

/**
 * Provides a service from its override when a test set one, and from the deployed layer otherwise.
 */
const selectLayer = <Identifier, Service, Failure, Requirements>(key: Context.Key<Identifier, Service>, override: Service | undefined, deployed: Layer.Layer<Identifier, Failure, Requirements>) => {
  return Option.match(Option.fromUndefinedOr(override), {
    onNone: Function.constant(deployed),
    onSome: (service) => {
      return Layer.succeed(key, service);
    },
  });
};

/**
 * Structured logging for Workers Logs: one JSON line per entry on the console method of its level, with defects
 * reported through the same loggers.
 */
const observabilityLayer = Layer.mergeAll(Logger.layer([Logger.withLeveledConsole(Logger.formatJson)]), ErrorReporter.layer([defectReporter]));

/**
 * The platform the Studio runs on: HTTP over `fetch`, Web Crypto randomness, Effect's clock, metric registry and JSON logging. Fibers yield on
 * microtasks, so a request's continuations stay in that request's async context instead of a timer another request
 * scheduled in this shared runtime.
 */
const platformLayer = (overrides: Overrides) => {
  return Layer.mergeAll(
    Layer.succeed(Scheduler.Scheduler, new Scheduler.MixedScheduler('sync')),
    observabilityLayer,
    FetchHttpClient.layer,
    selectLayer(FetchHttpClient.Fetch, overrides.fetch, Layer.empty),
    selectLayer(Clock.Clock, overrides.clock, Layer.empty),
    selectLayer(Metric.MetricRegistry, overrides.metricRegistry, Layer.empty),
    selectLayer(SecureRandom.SecureRandom, overrides.random, SecureRandom.layerWebCrypto),
  );
};

/**
 * The provider adapters below, wrapped so every call is measured on the provider metrics.
 */
const MEASURED_PROVIDER = Layer.mergeAll(Layer.effect(Generator, Generator.useSync(measuredGenerator)), Layer.effect(KeyVerification, KeyVerification.useSync(measuredKeyVerifier)));

/**
 * The BFL provider adapters for generations and key checks, with every call measured on the provider metrics.
 */
const MEASURED_BFL_PROVIDER = MEASURED_PROVIDER.pipe(Layer.provide(Layer.mergeAll(BflImageGenerator.layer, BflImageGenerator.keyVerificationLayer)));

/**
 * The application-wide adapters: the BFL provider, chat image downloads, preview rendering and credential crypto.
 */
const adapterLayer = (overrides: Overrides) => {
  return Layer.mergeAll(
    MEASURED_BFL_PROVIDER,
    selectLayer(Attachments, overrides.chatImages, ChatImageSource.layer),
    Layer.succeed(PreviewImages, overrides.previewRenderer ?? new ImagePreviewRenderer()),
    Aead.layerWebCrypto,
  );
};

/**
 * The event buses of the slices that announce domain events, each with its logging subscriber.
 */
const DOMAIN_EVENTS = Layer.mergeAll(loggedDomainEvents(ConnectionEvents, ConnectionEventSchema), loggedDomainEvents(GenerationEvents, GenerationEventSchema));

/**
 * Composes the whole application once: the Studio facade on its adapters, the domain event buses with their logging
 * subscribers, and the platform services.
 */
export const applicationLayer = (overrides: Overrides) => {
  return studioLayer.pipe(Layer.provideMerge(Layer.mergeAll(adapterLayer(overrides), DOMAIN_EVENTS)), Layer.provideMerge(platformLayer(overrides)));
};

/**
 * The application runtime one isolate builds once.
 */
type StudioRuntime = ManagedRuntime.ManagedRuntime<Layer.Success<ReturnType<typeof applicationLayer>>, Layer.Error<ReturnType<typeof applicationLayer>>>;

/**
 * The services one request brings to the application: its user data opener and, as a reference with a default,
 * its configuration provider.
 */
type RequestContext = Context.Context<UserData>;

/**
 * How the Remix actions of one request run Effect programs: on the isolate's runtime, with the request's services.
 */
const requestBoundary = (runtime: StudioRuntime, requestContext: RequestContext): EffectBoundary => {
  return {
    run: (program, signal) => {
      return runtime.runPromise(program.pipe(Effect.provideContext(requestContext)), { signal });
    },
    runSync: (effect) => {
      runtime.runSync(effect.pipe(Effect.provideContext(requestContext)));
    },
  };
};

/**
 * Builds the application runtime once and returns the Worker's fetch handler. The Remix router serves every
 * request; its actions run Effect programs on the runtime and delegate the MCP endpoint and the pages' RPCs to Effect HTTP
 * handlers sharing its memo map. All receive the request's bindings as request context: its storage and the
 * configuration provider every `Config` of the request reads.
 */
export const createApplication = (overrides: Overrides = {}) => {
  const memoMap = Layer.makeMemoMapUnsafe();
  const live = applicationLayer(overrides);
  const runtime = ManagedRuntime.make(live, { memoMap });
  // Builds the application synchronously before the MCP and RPC handlers share it through the memo map.
  const crypto = runtime.runSync(VAULT_CRYPTO);
  const mcp = HttpRouter.toWebHandler(mcpRoutes.pipe(Layer.provideMerge(live)), { disableLogger: true, memoMap });
  const rpc = HttpRouter.toWebHandler(rpcRoutes.pipe(Layer.provideMerge(live)), { disableLogger: true, memoMap });
  const assets = { boot: browserBoot, files: browserFiles, script: browserScript, stylesheet, version: assetVersion };

  return (request: Request, environment: Environment) => {
    const requestContext = Context.make(UserData, r2UserData(crypto, environment)).pipe(Context.add(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(environment)));

    return serveStudio(
      {
        assets,
        boundary: requestBoundary(runtime, requestContext),
        mcp: (incoming) => {
          return mcp.handler(incoming, requestContext);
        },
        rpc: (incoming, viewer) => {
          return rpc.handler(incoming, Context.add(requestContext, Viewer, viewer));
        },
      },
      request,
    );
  };
};

/**
 * The Cloudflare Worker entry point; one application runtime serves every request of the isolate.
 */
const worker = {
  fetch: createApplication(),
};

export default worker;
