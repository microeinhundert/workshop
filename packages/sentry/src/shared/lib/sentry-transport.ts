import { thrownError } from '@microeinhundert/effect-kit';
import { Array, Clock, DateTime, Duration, Effect, type Fiber, FiberSet, Function, MutableRef, Option, Redacted } from 'effect';
import { Headers, HttpClient, HttpClientRequest } from 'effect/http';

import { ownWordsOf } from '#src/shared/lib/own-words.ts';
import { sentryAuthHeader, type SentryDsn } from '#src/shared/lib/sentry-dsn.ts';
import { dataCategoryOf, encodeEnvelope, SENTRY_ENVELOPE_CONTENT_TYPE, type SentryEnvelope } from '#src/shared/lib/sentry-envelope.ts';
import { markInternal } from '#src/shared/lib/sentry-internal.ts';
import type { ResolvedSentryOptions } from '#src/shared/lib/sentry-options.ts';
import { isRateLimited, NO_RATE_LIMITS, type RateLimits, updateRateLimits } from '#src/shared/lib/sentry-rate-limits.ts';
import type { SentryScrubber } from '#src/shared/lib/sentry-scrub.ts';

/**
 * The most envelopes in flight at once; a send beyond them is dropped, as the official SDK's buffer drops it.
 */
const MAX_PENDING_SENDS = 64;

/**
 * The first status of the answers Sentry refuses an envelope with.
 */
const FIRST_FAILED_STATUS = 400;

/**
 * Sends envelopes in the background and waits for those in flight.
 */
export interface SentryTransport {
  readonly flush: (timeout: Duration.Input) => Effect.Effect<boolean>;
  readonly send: (envelope: SentryEnvelope) => void;
}

/**
 * What the transport's sends share: the endpoint, the client, the rate limits Sentry
 * named, the sends in flight, the fibers they run in and what every text is scrubbed with.
 */
interface TransportState {
  readonly authHeader: Redacted.Redacted;
  readonly dsn: SentryDsn;
  readonly fibers: FiberSet.FiberSet<void>;
  readonly httpClient: HttpClient.HttpClient;
  readonly pending: MutableRef.MutableRef<number>;
  readonly rateLimits: MutableRef.MutableRef<RateLimits>;
  readonly run: (effect: Effect.Effect<void>) => Fiber.Fiber<void>;
  readonly scrubber: SentryScrubber;
}

/**
 * Logs that an envelope was dropped, with why.
 */
const logDropped = (reason: string) => {
  return Effect.logWarning('sentry_envelope_dropped').pipe(Effect.annotateLogs('reason', reason), markInternal);
};

/**
 * The reading of the monotonic clock the rate limits are counted on, so that
 * a time of day that is set meanwhile neither ends nor prolongs a limit.
 */
const monotonicNow = Effect.map(Clock.monotonicTimeNanos, Duration.nanos);

/**
 * Keeps the rate limits a response that has just arrived names.
 */
const keepRateLimits = Effect.fnUntraced(function* (state: TransportState, response: { readonly headers: Headers.Headers; readonly status: number }) {
  const date = yield* DateTime.now;
  const now = yield* monotonicNow;

  MutableRef.update(state.rateLimits, (limits) => {
    return updateRateLimits(limits, {
      date,
      now,
      rateLimits: Headers.get(response.headers, 'x-sentry-rate-limits'),
      retryAfter: Headers.get(response.headers, 'retry-after'),
      status: response.status,
    });
  });
});

/**
 * The items of an envelope a send posts: those of no category Sentry rate-limits now.
 */
const allowedItemsOf = Effect.fnUntraced(function* (state: TransportState, envelope: SentryEnvelope) {
  const now = yield* monotonicNow;

  return Array.filter(envelope.items, (item) => {
    return !isRateLimited(MutableRef.get(state.rateLimits), dataCategoryOf(item), now);
  });
});

/**
 * The request that posts an encoded envelope to the DSN's endpoint.
 */
const requestOf = (state: TransportState, body: string) => {
  return HttpClientRequest.post(state.dsn.envelopeUrl).pipe(HttpClientRequest.setHeader('X-Sentry-Auth', Redacted.value(state.authHeader)), HttpClientRequest.bodyText(body, SENTRY_ENVELOPE_CONTENT_TYPE));
};

/**
 * Posts an envelope without the items of a rate-limited category and keeps the limits
 * Sentry answers with; untraced, so the send never shows up as a span of its own, logging
 * a failure instead of failing, and counted out of the sends in flight once it ends.
 */
const sendInBackground = Effect.fnUntraced(
  function* (state: TransportState, envelope: SentryEnvelope) {
    const items = yield* allowedItemsOf(state, envelope);

    if (Array.isReadonlyArrayEmpty(items)) {
      return yield* logDropped('rate_limited');
    }

    const body = yield* encodeEnvelope(
      {
        ...envelope,
        items,
      },
      state.scrubber,
    );

    const response = yield* state.httpClient.execute(requestOf(state, body));

    yield* keepRateLimits(state, response);

    if (response.status >= FIRST_FAILED_STATUS) {
      return yield* logDropped(`status_${response.status}`);
    }
  },
  (effect, state) => {
    return effect.pipe(
      Effect.catchTags({
        HttpClientError: () => {
          return logDropped('send_failed');
        },
        SchemaError: () => {
          return logDropped('encode_failed');
        },
      }),
      Effect.catchDefect((defect) => {
        // The kind alone (an error's name): the defect's message and properties may hold the event or the DSN. None is
        // a value that is no error, and an error too that does not tell its name and message.
        const kind = Option.match(thrownError(defect), {
          onNone: Function.constant('unnamed'),
          onSome: (error) => {
            return error.name;
          },
        });

        return logDropped('send_defect').pipe(Effect.annotateLogs('defect_kind', kind));
      }),
      Effect.ensuring(
        Effect.sync(() => {
          MutableRef.decrement(state.pending);
        }),
      ),
      Effect.withTracerEnabled(false),
    );
  },
);

/**
 * Waits up to a timeout for the sends in flight, succeeding with whether they all ended.
 */
const flushSends = (state: TransportState, timeout: Duration.Input) => {
  return FiberSet.awaitEmpty(state.fibers).pipe(Effect.timeoutOption(timeout), Effect.map(Option.isSome));
};

/**
 * Starts a send in the background, or drops it when the sends in flight are at their limit.
 */
const sendEnvelope = (state: TransportState, envelope: SentryEnvelope) => {
  if (MutableRef.get(state.pending) >= MAX_PENDING_SENDS) {
    state.run(logDropped('queue_full'));

    return;
  }

  MutableRef.increment(state.pending);

  state.run(sendInBackground(state, envelope));
};

/**
 * Sends envelopes to a DSN's endpoint over the `HttpClient`, in fibers of the scope it is built in: it drops the items
 * of a category Sentry rate-limits and keeps the limits each answer names. Closing the scope stops the sends in flight,
 * and nothing is sent after it. A send never fails its caller: a failed or refused one is logged as
 * `sentry_envelope_dropped`, with its reason and never the envelope.
 */
export const makeSentryTransport = Effect.fnUntraced(function* (dsn: SentryDsn, options: ResolvedSentryOptions) {
  const fibers = yield* FiberSet.make<void>();

  const state: TransportState = {
    authHeader: sentryAuthHeader(dsn, options.sdk),
    dsn,
    fibers,
    httpClient: yield* HttpClient.HttpClient,
    pending: MutableRef.make(0),
    rateLimits: MutableRef.make(NO_RATE_LIMITS),
    run: yield* FiberSet.runtime(fibers)(),
    scrubber: {
      ownWords: ownWordsOf(options),
      scrub: options.scrub,
    },
  };

  const transport: SentryTransport = {
    /**
     * Waits for the sends in flight.
     */
    flush: (timeout) => {
      return flushSends(state, timeout);
    },
    /**
     * Sends an envelope in the background.
     */
    send: (envelope) => {
      sendEnvelope(state, envelope);
    },
  };

  return transport;
});
