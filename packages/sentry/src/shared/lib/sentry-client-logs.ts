import { Array, Duration, Effect, Function, MutableRef, Option, pipe, Record, Schedule, Struct } from 'effect';

import { optionalField } from '#src/shared/lib/optional-field.ts';
import { annotationsOf, type AnyFiber, type ClientState, nowSeconds, sentAt, spanOf } from '#src/shared/lib/sentry-client-state.ts';
import { SentryEnvelopeItem } from '#src/shared/lib/sentry-envelope.ts';
import { SentrySpanIdSchema, SentryTraceIdSchema } from '#src/shared/lib/sentry-ids.ts';
import { logAttribute, type SentryLog, type SentryLogLevel, SEVERITY_NUMBERS } from '#src/shared/lib/sentry-log.ts';
import type { ResolvedSentryOptions } from '#src/shared/lib/sentry-options.ts';

/**
 * The most logs a batch holds; one more sends the batch at once.
 */
const MAX_LOG_BATCH = 100;

/**
 * How often the logs collected so far are sent.
 */
const LOG_FLUSH_INTERVAL = Duration.seconds(5);

/**
 * Sends the logs collected so far, if any, in one envelope.
 */
export const flushLogs = (state: ClientState) => {
  const batch = MutableRef.getAndSet(state.logs, []);

  if (!Array.isReadonlyArrayNonEmpty(batch)) {
    return;
  }

  state.transport.send({
    header: {
      sdk: state.options.sdk,
      sentAt: sentAt(state),
    },
    items: [
      SentryEnvelopeItem.Logs({
        logs: batch,
      }),
    ],
  });
};

/**
 * The attributes of a log: the fiber's annotations without the package's internal mark, then the client's own.
 */
const logAttributesOf = (state: ClientState, fiber: AnyFiber) => {
  return pipe(Struct.assign(annotationsOf(fiber), state.clientAttributes), Record.map(logAttribute));
};

/**
 * Builds the logs of a client's fibers, each in its span's trace or the client's own.
 */
const logOf = (state: ClientState) => {
  return (fiber: AnyFiber, level: SentryLogLevel, body: string): SentryLog => {
    const span = spanOf(fiber);

    return {
      ...optionalField(
        'spanId',
        Option.map(span, (current) => {
          return SentrySpanIdSchema.make(current.spanId);
        }),
      ),
      attributes: logAttributesOf(state, fiber),
      body,
      level,
      severityNumber: SEVERITY_NUMBERS.get(level),
      timestamp: nowSeconds(state),
      traceId: Option.match(span, {
        onNone: Function.constant(state.fallbackTraceId),
        onSome: (current) => {
          return SentryTraceIdSchema.make(current.traceId);
        },
      }),
    };
  };
};

/**
 * Collects the logs `beforeSendLog` keeps, when logs are on, and sends the batch once it is full.
 */
export const captureLog = (state: ClientState) => {
  const build = logOf(state);

  return (fiber: AnyFiber, level: SentryLogLevel, body: string) => {
    if (!state.options.enableLogs) {
      return;
    }

    const kept = state.options.beforeSendLog(build(fiber, level, body));

    if (Option.isNone(kept)) {
      return;
    }

    MutableRef.update(state.logs, Array.append(kept.value));

    if (MutableRef.get(state.logs).length >= MAX_LOG_BATCH) {
      flushLogs(state);
    }
  };
};

/**
 * The attributes every log of a client carries.
 */
export const clientAttributesOf = (options: ResolvedSentryOptions) => {
  return {
    ...optionalField('sentry.environment', options.environment),
    ...optionalField('sentry.release', options.release),
    'sentry.sdk.name': options.sdk.name,
    'sentry.sdk.version': options.sdk.version,
  };
};

/**
 * Sends the logs collected so far, on the client's interval and when its scope closes.
 */
export const flushLogsPeriodically = (state: ClientState) => {
  const flushNow = Effect.sync(() => {
    flushLogs(state);
  });

  return Effect.gen(function* () {
    yield* flushNow.pipe(Function.constant, Effect.addFinalizer);

    yield* flushNow.pipe(Effect.repeat(Schedule.spaced(LOG_FLUSH_INTERVAL)), Effect.withTracerEnabled(false), Effect.forkScoped);
  });
};
