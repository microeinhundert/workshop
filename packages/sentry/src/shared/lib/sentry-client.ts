import { Clock, Context, type Duration, Effect, FiberSet, Function, Layer, MutableRef, Option, Random, Redacted, type Tracer } from 'effect';

import { optionalField } from '#src/shared/lib/optional-field.ts';
import { clientAttributesOf } from '#src/shared/lib/own-words.ts';
import { breadcrumbsIn, CurrentIsolationBreadcrumbs, makeBreadcrumbBuffer, recordBreadcrumb, type SentryBreadcrumbInput } from '#src/shared/lib/sentry-breadcrumbs.ts';
import { guardCallbacks, logCallbackThrew } from '#src/shared/lib/sentry-callbacks.ts';
import { captureLog, flushLogs, flushLogsPeriodically } from '#src/shared/lib/sentry-client-logs.ts';
import { annotationTagsOf, type AnyFiber, type ClientState, LONG_ID_DIGITS, newEventId, nowSeconds, sentAt, spanOf } from '#src/shared/lib/sentry-client-state.ts';
import { parseSentryDsn, type SentryDsn } from '#src/shared/lib/sentry-dsn.ts';
import type { DynamicSamplingContext } from '#src/shared/lib/sentry-dynamic-sampling-context.ts';
import { SentryEnvelopeItem } from '#src/shared/lib/sentry-envelope.ts';
import { buildEvent, type SentryEventDraft } from '#src/shared/lib/sentry-event-builder.ts';
import type { SentryEvent } from '#src/shared/lib/sentry-event.ts';
import { type SentryEventId, SentryTraceIdSchema } from '#src/shared/lib/sentry-ids.ts';
import type { SentryLog, SentryLogLevel } from '#src/shared/lib/sentry-log.ts';
import { type ResolvedSentryOptions, resolveSentryOptions, type SentryEventHint, type SentryOptions } from '#src/shared/lib/sentry-options.ts';
import { isSampledBy, randomHex } from '#src/shared/lib/sentry-random.ts';
import { CurrentSentryScope } from '#src/shared/lib/sentry-scope.ts';
import type { TransactionSpan } from '#src/shared/lib/sentry-span.ts';
import { samplingContextOf } from '#src/shared/lib/sentry-trace-context.ts';
import { transactionEventOf } from '#src/shared/lib/sentry-transaction.ts';
import { makeSentryTransport } from '#src/shared/lib/sentry-transport.ts';

/**
 * The client every part of the package sends through: it builds events, transactions and logs from the fiber that
 * captured them and sends them in the background. Each call is synchronous, so a logger, a tracer and an error
 * reporter, which run outside any effect, use it as the Effect API does.
 */
export interface SentryClientPort {
  readonly addBreadcrumb: (fiber: AnyFiber, breadcrumb: SentryBreadcrumbInput) => void;
  readonly captureEvent: (fiber: AnyFiber, draft: SentryEventDraft, hint: SentryEventHint) => Option.Option<SentryEventId>;
  readonly captureLog: (fiber: AnyFiber, level: SentryLogLevel, body: string) => void;
  readonly dsn: SentryDsn;
  readonly flush: (timeout: Duration.Input) => Effect.Effect<boolean>;
  readonly options: ResolvedSentryOptions;
  readonly random: Random.Random;
  readonly samplingContextOf: (span: Tracer.AnySpan) => DynamicSamplingContext;
  readonly sendTransaction: (root: TransactionSpan) => void;
}

/**
 * Where a program's client is held. Whoever has something to send asks for the
 * client at that moment, so one that was taken away is reached by nothing.
 */
interface SentryClientHolder {
  readonly current: () => Option.Option<SentryClientPort>;
}

/**
 * The holder of the Sentry client of the running program; without
 * it, or while it holds none, every capture does nothing.
 */
export class SentryClient extends Context.Service<SentryClient, SentryClientHolder>()('@microeinhundert/sentry/shared/lib/sentry-client/SentryClient') {}

/**
 * The client of the running program, if it has one now.
 */
export const currentClient = Effect.map(
  Effect.serviceOption(SentryClient),
  Option.flatMap((holder) => {
    return holder.current();
  }),
);

/**
 * The breadcrumbs a fiber records into: its isolation scope's, else the client's.
 */
const breadcrumbsOf = (state: ClientState, fiber: AnyFiber) => {
  return Option.getOrElse(fiber.getRef(CurrentIsolationBreadcrumbs), Function.constant(state.globalBreadcrumbs));
};

/**
 * The dynamic sampling context of a span's trace.
 */
const samplingContextOfSpan = (state: ClientState, span: Tracer.AnySpan) => {
  return samplingContextOf(span, state.samplingBase);
};

/**
 * Sends an event `beforeSend` kept, with the trace's sampling context in the envelope's header.
 */
const sendEvent = (state: ClientState, span: Option.Option<Tracer.AnySpan>, event: SentryEvent) => {
  state.transport.send({
    header: {
      ...optionalField(
        'trace',
        Option.map(span, (current) => {
          return samplingContextOfSpan(state, current);
        }),
      ),
      eventId: event.eventId,
      sdk: state.options.sdk,
      sentAt: sentAt(state),
    },
    items: [
      SentryEnvelopeItem.Event({
        event,
      }),
    ],
  });

  return event.eventId;
};

/**
 * Builds an event from a draft and the fiber that captured it, sampled by
 * `sampleRate`, and sends what `beforeSend` keeps; returns the id of the event sent.
 */
const captureEvent = (state: ClientState) => {
  /**
   * Captures an event of a fiber.
   */
  return (fiber: AnyFiber, draft: SentryEventDraft, hint: SentryEventHint): Option.Option<SentryEventId> => {
    if (!isSampledBy(state.random.nextDoubleUnsafe(), state.options.sampleRate)) {
      return Option.none();
    }

    const span = spanOf(fiber);

    const event = buildEvent(
      draft,
      {
        environment: state.options.environment,
        eventId: newEventId(state),
        release: state.options.release,
        sdk: state.options.sdk,
        serverName: state.options.serverName,
        tags: state.options.tags,
        timestamp: nowSeconds(state),
      },
      {
        breadcrumbs: breadcrumbsIn(breadcrumbsOf(state, fiber), state.fallbackTraceId),
        scope: fiber.getRef(CurrentSentryScope),
        span,
        tags: annotationTagsOf(fiber),
      },
    );

    return Option.map(state.options.beforeSend(event, hint), (kept) => {
      return sendEvent(state, span, kept);
    });
  };
};

/**
 * Records a breadcrumb `beforeBreadcrumb` keeps into the fiber's
 * breadcrumbs, stamped with the current time unless it has a timestamp.
 */
const addBreadcrumb = (state: ClientState, fiber: AnyFiber, breadcrumb: SentryBreadcrumbInput) => {
  const kept = state.options.beforeBreadcrumb({
    timestamp: nowSeconds(state),
    ...breadcrumb,
  });

  if (Option.isNone(kept)) {
    return;
  }

  recordBreadcrumb(breadcrumbsOf(state, fiber), kept.value, {
    client: state.fallbackTraceId,
    maxBreadcrumbs: state.options.maxBreadcrumbs,
  });
};

/**
 * Sends the transaction of an ended root span that `beforeSendTransaction` keeps.
 */
const sendTransaction = (state: ClientState, root: TransactionSpan) => {
  const kept = state.options.beforeSendTransaction(
    transactionEventOf(root, {
      environment: state.options.environment,
      eventId: newEventId(state),
      release: state.options.release,
      sdk: state.options.sdk,
      serverName: state.options.serverName,
      tags: state.options.tags,
    }),
  );

  if (Option.isNone(kept)) {
    return;
  }

  state.transport.send({
    header: {
      eventId: kept.value.eventId,
      sdk: state.options.sdk,
      sentAt: sentAt(state),
      trace: samplingContextOfSpan(state, root),
    },
    items: [
      SentryEnvelopeItem.Transaction({
        event: kept.value,
      }),
    ],
  });
};

/**
 * Sends the logs collected so far and waits up to a timeout for every envelope in flight.
 */
const flush = (state: ClientState, timeout: Duration.Input) => {
  return Effect.suspend(() => {
    flushLogs(state);

    return state.transport.flush(timeout);
  });
};

/**
 * The client's calls over its state.
 */
const clientOf = (state: ClientState): SentryClientPort => {
  return {
    /**
     * Records a breadcrumb.
     */
    addBreadcrumb: (fiber, breadcrumb) => {
      addBreadcrumb(state, fiber, breadcrumb);
    },
    captureEvent: captureEvent(state),
    captureLog: captureLog(state),
    dsn: state.dsn,
    /**
     * Sends the logs collected so far and waits for the envelopes in flight.
     */
    flush: (timeout) => {
      return flush(state, timeout);
    },
    options: state.options,
    random: state.random,
    /**
     * The dynamic sampling context of a span's trace.
     */
    samplingContextOf: (span) => {
      return samplingContextOfSpan(state, span);
    },
    /**
     * Sends a transaction.
     */
    sendTransaction: (root) => {
      sendTransaction(state, root);
    },
  };
};

/**
 * Builds the client of a set of options in the scope it is built in: closing the scope throws away the logs collected
 * so far and stops the envelopes in flight, and nothing is sent after it. Flush the client before to send them.
 */
export const makeSentryClient = Effect.fnUntraced(function* (input: SentryOptions) {
  const resolved = resolveSentryOptions(input);
  const dsn = yield* parseSentryDsn(input.dsn);
  const random = yield* Random.Random;
  const runInternal = yield* FiberSet.makeRuntime<never, void, never>();
  const transport = yield* makeSentryTransport(dsn, resolved);

  const options = guardCallbacks(resolved, (callback) => {
    runInternal(logCallbackThrew(callback));
  });

  const state: ClientState = {
    clientAttributes: clientAttributesOf(options),
    clock: yield* Clock.Clock,
    dsn,
    fallbackTraceId: SentryTraceIdSchema.make(randomHex(random, LONG_ID_DIGITS)),
    globalBreadcrumbs: makeBreadcrumbBuffer(),
    logs: MutableRef.make<readonly SentryLog[]>([]),
    options,
    random,
    samplingBase: {
      environment: options.environment,
      publicKey: Redacted.value(dsn.publicKey),
      release: options.release,
    },
    transport,
  };

  yield* flushLogsPeriodically(state);

  return clientOf(state);
});

/**
 * The client of a set of options, held for as long as the layer lives: closing the layer sends the logs collected so
 * far and waits up to the shutdown timeout for the envelopes in flight.
 */
export const layerClient = (options: SentryOptions) => {
  return Layer.effect(
    SentryClient,
    Effect.gen(function* () {
      const client = yield* makeSentryClient(options);

      yield* Effect.addFinalizer(() => {
        return client.flush(client.options.shutdownTimeout);
      });

      return SentryClient.of({
        current: Function.constant(Option.some(client)),
      });
    }),
  );
};
