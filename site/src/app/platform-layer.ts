import { Clock, Console, ErrorReporter, Layer, Logger, Metric, Scheduler } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { FetchHttpClient } from 'effect/http';

import { defectReporter } from '@/app/http/defect-reporting';
import { type Overrides, selectLayer } from '@/app/layer-overrides';

/**
 * Structured logging for Workers Logs: one JSON line per entry on the console method of its level, with defects
 * reported through the same loggers.
 */
const observabilityLayer = Layer.mergeAll(Logger.layer([Logger.withLeveledConsole(Logger.formatJson)]), ErrorReporter.layer([defectReporter]));

/**
 * The platform the Studio runs on: HTTP over `fetch`, Web Crypto randomness, Effect's clock, console, metric registry and JSON logging. Fibers yield on
 * microtasks, so a request's continuations stay in that request's async context instead of a timer another request
 * scheduled in this shared runtime.
 */
export const platformLayer = (overrides: Overrides) => {
  return Layer.mergeAll(
    Layer.succeed(Scheduler.Scheduler, new Scheduler.MixedScheduler('sync')),
    observabilityLayer,
    FetchHttpClient.layer,
    selectLayer(FetchHttpClient.Fetch, overrides.fetch, Layer.empty),
    selectLayer(Clock.Clock, overrides.clock, Layer.empty),
    selectLayer(Console.Console, overrides.console, Layer.empty),
    selectLayer(Metric.MetricRegistry, overrides.metricRegistry, Layer.empty),
    selectLayer(SecureRandom.SecureRandom, overrides.random, SecureRandom.layerWebCrypto),
  );
};
