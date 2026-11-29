import { ErrorReporter, Layer, Logger, Scheduler } from 'effect';
import { Digest, SecureRandom } from 'effect/crypto';
import { FetchHttpClient } from 'effect/http';

import { devClockLayer } from '#src/app/dev-clock.ts';
import { defectReporter } from '#src/app/http/defect-reporting.ts';

/**
 * Structured logging for Workers Logs: one JSON line per entry on the console method of its level, with defects
 * reported through the same loggers.
 */
const observabilityLayer = Layer.mergeAll(Logger.layer([Logger.withLeveledConsole(Logger.formatJson)]), ErrorReporter.layer([defectReporter]));

/**
 * The platform the Studio runs on: HTTP over the global `fetch`, Web Crypto randomness and digests, JSON logging and the
 * clock `devClockLayer` chooses for the `STUDIO_CLOCK_START` and `STUDIO_SERVER_STARTED_AT` defines (Effect's own clock
 * in every build), beside the defaults of Effect's console and metric registry. Fibers yield on microtasks, so a
 * request's continuations stay in that request's async context instead of a timer another request scheduled in this
 * shared runtime.
 */
export const platformLayer = Layer.mergeAll(
  Layer.succeed(Scheduler.Scheduler, new Scheduler.MixedScheduler('sync')),
  observabilityLayer,
  FetchHttpClient.layer,
  SecureRandom.layerWebCrypto,
  Digest.layerWebCrypto,
  devClockLayer(import.meta.env.STUDIO_CLOCK_START, import.meta.env.STUDIO_SERVER_STARTED_AT),
);
