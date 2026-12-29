import { type Clock, Context, DateTime, Duration, type Fiber, type MutableRef, Option, pipe, Predicate, type Random, Record, References, Tracer } from 'effect';

import type { SentryBreadcrumbBuffer } from '#src/shared/lib/sentry-breadcrumbs.ts';
import type { SentryDsn } from '#src/shared/lib/sentry-dsn.ts';
import { SentryEventIdSchema, type SentryTraceId } from '#src/shared/lib/sentry-ids.ts';
import { SENTRY_INTERNAL_ANNOTATION } from '#src/shared/lib/sentry-internal.ts';
import type { SentryLog } from '#src/shared/lib/sentry-log.ts';
import type { ResolvedSentryOptions } from '#src/shared/lib/sentry-options.ts';
import { randomHex } from '#src/shared/lib/sentry-random.ts';
import type { SamplingContextBase } from '#src/shared/lib/sentry-trace-context.ts';
import type { SentryTransport } from '#src/shared/lib/sentry-transport.ts';

/**
 * The digits of an event or trace id.
 */
export const LONG_ID_DIGITS = 32;

/**
 * The milliseconds of a second, which Sentry's timestamps count in.
 */
const MILLIS_PER_SECOND = Duration.toMillis(Duration.seconds(1));

/**
 * The fiber a capture runs in, whose scope, annotations, breadcrumbs and span it reads.
 */
export type AnyFiber = Fiber.Fiber<unknown, unknown>;

/**
 * What the client's calls share: its options, endpoint, clock, randomness and transport, the breadcrumbs of fibers
 * outside an isolation scope, the logs collected so far and the attributes every log carries.
 */
export interface ClientState {
  readonly clientAttributes: {
    readonly [key: string]: string;
  };
  readonly clock: Clock.Clock;
  readonly dsn: SentryDsn;
  readonly fallbackTraceId: SentryTraceId;
  readonly globalBreadcrumbs: SentryBreadcrumbBuffer;
  readonly logs: MutableRef.MutableRef<readonly SentryLog[]>;
  readonly options: ResolvedSentryOptions;
  readonly random: Random.Random;
  readonly samplingBase: SamplingContextBase;
  readonly transport: SentryTransport;
}

/**
 * The time, in the seconds Sentry's timestamps count.
 */
export const nowSeconds = (state: ClientState) => {
  return state.clock.currentTimeMillisUnsafe() / MILLIS_PER_SECOND;
};

/**
 * The time an envelope is sent at, as its header writes it.
 */
export const sentAt = (state: ClientState) => {
  return DateTime.formatIso(DateTime.makeUnsafe(state.clock.currentTimeMillisUnsafe()));
};

/**
 * A new event id.
 */
export const newEventId = (state: ClientState) => {
  return SentryEventIdSchema.make(randomHex(state.random, LONG_ID_DIGITS));
};

/**
 * The nearest span that is one of a trace: a program that turned its tracer
 * off gives work spans without ids, which stand for the span around them.
 */
const tracedSpan = (span: Tracer.AnySpan): Option.Option<Tracer.AnySpan> => {
  if (!Context.get(span.annotations, Tracer.DisablePropagation)) {
    return Option.some(span);
  }

  if (!Predicate.isTagged(span, 'Span')) {
    return Option.none();
  }

  return Option.flatMap(span.parent, tracedSpan);
};

/**
 * The span of a trace a fiber runs in, if any.
 */
export const spanOf = (fiber: AnyFiber) => {
  return Option.flatMap(Context.getOption(fiber.context, Tracer.ParentSpan), tracedSpan);
};

/**
 * The log annotations of a fiber, without the package's own marker.
 */
export const annotationsOf = (fiber: AnyFiber) => {
  return Record.remove(fiber.getRef(References.CurrentLogAnnotations), SENTRY_INTERNAL_ANNOTATION);
};

/**
 * The string log annotations of a fiber, as tags, without the package's own marker.
 */
export const annotationTagsOf = (fiber: AnyFiber) => {
  return pipe(annotationsOf(fiber), Record.filter(Predicate.isString));
};
