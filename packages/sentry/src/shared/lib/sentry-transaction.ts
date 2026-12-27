import { Array, Match, MutableRef, Option, pipe } from 'effect';

import { nonEmptyField, optionalField } from '#src/shared/lib/optional-field.ts';
import type { OwnWords } from '#src/shared/lib/own-words.ts';
import type { SentryEvent, SentrySpan } from '#src/shared/lib/sentry-event.ts';
import type { SentryEventId } from '#src/shared/lib/sentry-ids.ts';
import { eventSdkOf, type SentrySdk } from '#src/shared/lib/sentry-sdk.ts';
import type { TransactionSpan } from '#src/shared/lib/sentry-span.ts';
import { operationOf, secondsOf, SENTRY_SPAN_ORIGIN, spanDataOf, statusOf, traceContextOf } from '#src/shared/lib/sentry-trace-context.ts';

/**
 * What a transaction event takes from the client rather than its spans.
 */
interface TransactionEventBase {
  readonly environment: Option.Option<string>;
  readonly eventId: SentryEventId;
  readonly release: Option.Option<string>;
  readonly sdk: SentrySdk;
  readonly serverName: Option.Option<string>;
  readonly tags: OwnWords;
}

/**
 * When a span started and ended, in seconds; a span still running counts as ending when it started.
 */
const timesOf = (span: TransactionSpan) => {
  return Match.valueTags(span.status, {
    Ended: (status) => {
      return {
        endTime: secondsOf(status.endTime),
        exit: Option.some(status.exit),
        startTime: secondsOf(status.startTime),
      };
    },
    Started: (status) => {
      return {
        endTime: secondsOf(status.startTime),
        exit: Option.none(),
        startTime: secondsOf(status.startTime),
      };
    },
  });
};

/**
 * A child span as the transaction event lists it.
 */
const childSpanOf = (span: TransactionSpan): SentrySpan => {
  const times = timesOf(span);

  return {
    ...traceContextOf(span),
    ...optionalField('op', operationOf(span)),
    ...optionalField('status', Option.map(times.exit, statusOf)),
    data: spanDataOf(span),
    description: span.name,
    origin: SENTRY_SPAN_ORIGIN,
    startTimestamp: times.startTime,
    timestamp: times.endTime,
  };
};

/**
 * The transaction event of an ended root span: the root as the trace context and every child ended before it.
 */
export const transactionEventOf = (root: TransactionSpan, base: TransactionEventBase): SentryEvent => {
  const times = timesOf(root);

  return {
    ...optionalField('environment', base.environment),
    ...optionalField('release', base.release),
    ...optionalField('serverName', base.serverName),
    ...nonEmptyField('tags', base.tags),
    contexts: {
      trace: {
        ...traceContextOf(root),
        ...optionalField('op', operationOf(root)),
        ...optionalField('status', Option.map(times.exit, statusOf)),
        data: spanDataOf(root),
        origin: SENTRY_SPAN_ORIGIN,
      },
    },
    eventId: base.eventId,
    platform: 'javascript',
    sdk: eventSdkOf(base.sdk),
    spans: pipe(MutableRef.get(root.transaction.children), Option.getOrElse(Array.empty<TransactionSpan>), Array.map(childSpanOf)),
    startTimestamp: times.startTime,
    timestamp: times.endTime,
    transaction: root.name,
    type: 'transaction',
  };
};
