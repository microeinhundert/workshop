import { Effect, Layer, Tracer } from 'effect';

import { SentryClient } from '#src/shared/lib/sentry-client.ts';
import { layerErrorReporter } from '#src/shared/lib/sentry-error-reporter.ts';
import { layerLogger } from '#src/shared/lib/sentry-logger.ts';
import { makeSentryTracer } from '#src/shared/lib/sentry-tracer.ts';

/**
 * The tracer, logger and error reporter that send through the program's client: spans become transactions, logs
 * breadcrumbs and Sentry logs, and the errors Effect reports error events. Each asks for the client whenever it has
 * something to send, so while there is none it sends and keeps nothing.
 */
export const layerInstrumentation = Layer.mergeAll(Layer.effect(Tracer.Tracer, Effect.map(Effect.service(SentryClient), makeSentryTracer)), layerLogger, layerErrorReporter);
