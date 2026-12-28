import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, pipe, Ref, String } from 'effect';
import { Headers, HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';

import { captureMessage, continueTrace, SENTRY_OP_ATTRIBUTE, traceHeaders, withTracePropagation } from '#src/app/sentry.ts';
import { withInternalLogs } from '#tests/helpers/recorded-logs.ts';
import { countOf, holdsText, runWithSentry } from '#tests/helpers/recording-sentry.ts';

/**
 * The trace of an incoming request.
 */
const INCOMING_TRACE = 'fedcba9876543210fedcba9876543210';

/**
 * The span of an incoming request.
 */
const INCOMING_SPAN = '0123456789abcdef';

/**
 * A checkout with a step inside it.
 */
const checkout = Effect.void.pipe(
  Effect.withSpan('reserve stock', {
    attributes: {
      items: 3,
    },
  }),
  Effect.withSpan('checkout', {
    attributes: {
      [SENTRY_OP_ATTRIBUTE]: 'http.server',
    },
    kind: 'server',
  }),
);

/**
 * An HTTP client that records the headers of every request and answers it with an empty 204.
 */
const makeRecordingClient = Effect.fnUntraced(function* () {
  const headers = yield* Ref.make<readonly Headers.Headers[]>([]);

  const client = HttpClient.make((request) => {
    return Effect.as(
      Ref.update(headers, (sent) => {
        return [...sent, request.headers];
      }),
      HttpClientResponse.fromWeb(
        request,
        new Response(null, {
          status: 204,
        }),
      ),
    );
  });

  return {
    client: withTracePropagation(client),
    headers: Ref.get(headers),
  };
});

describe('sentry tracing', () => {
  describe('the tracer', () => {
    it.effect('sends a root span as a transaction with its children as spans', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(checkout, {
          tracesSampleRate: 1,
        });

        assert.strictEqual(sent.length, 1);
        assert.isTrue(holdsText(sent, '"type":"transaction"'));
        assert.isTrue(holdsText(sent, '"transaction":"checkout"'));
        assert.isTrue(holdsText(sent, '"op":"http.server"'));
        assert.isTrue(holdsText(sent, '"description":"reserve stock"'));
        assert.isTrue(holdsText(sent, '"sampled":"true"'));
      });
    });

    it.effect('sends no transaction without a traces sample rate', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(checkout);

        assert.strictEqual(sent.length, 0);
      });
    });

    it.effect('samples each root by the tracesSampler', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(checkout, {
          tracesSampler: (context) => {
            if (context.name !== 'checkout') {
              return 1;
            }

            return 0;
          },
        });

        assert.strictEqual(sent.length, 0);
      });
    });

    it.effect('sends nothing beforeSendTransaction drops', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(checkout, {
          beforeSendTransaction: Option.none,
          tracesSampleRate: 1,
        });

        assert.strictEqual(sent.length, 0);
      });
    });

    it.effect('samples no trace and logs which callback threw when tracesSampler throws', () => {
      return Effect.gen(function* () {
        const { logged, value } = yield* withInternalLogs(
          'sentry_callback_threw',
          'callback',
          runWithSentry(checkout, {
            tracesSampler: () => {
              throw new RangeError('tracesSampler failed');
            },
          }),
        );

        assert.strictEqual(value.sent.length, 0);
        assert.deepStrictEqual(logged, ['traces_sampler']);
      });
    });

    it.effect('drops the transaction and logs which callback threw when beforeSendTransaction throws', () => {
      return Effect.gen(function* () {
        const { logged, value } = yield* withInternalLogs(
          'sentry_callback_threw',
          'callback',
          runWithSentry(checkout, {
            beforeSendTransaction: () => {
              throw new RangeError('beforeSendTransaction failed');
            },
            tracesSampleRate: 1,
          }),
        );

        assert.strictEqual(value.sent.length, 0);
        assert.deepStrictEqual(logged, ['before_send_transaction']);
      });
    });

    it.effect('links an event to the span it was captured in', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(captureMessage('checkout started').pipe(Effect.withSpan('checkout')), {
          tracesSampleRate: 1,
        });

        assert.strictEqual(sent.length, 2);
        assert.isTrue(holdsText(sent, '"type":"event"'));
        assert.isTrue(holdsText(sent, '"trace":{"'));
      });
    });
  });

  describe('continueTrace', () => {
    it.effect('continues the trace of the incoming headers with their sampling decision', () => {
      return Effect.gen(function* () {
        const incoming = Headers.fromInput({
          baggage: 'sentry-trace_id=fedcba9876543210fedcba9876543210,sentry-public_key=upstream,sentry-sample_rand=0.25,sentry-environment=prod',
          'sentry-trace': `${INCOMING_TRACE}-${INCOMING_SPAN}-1`,
        });

        const { sent } = yield* runWithSentry(checkout.pipe(continueTrace(incoming)), {
          tracesSampleRate: 0,
        });

        assert.strictEqual(sent.length, 1);
        assert.isTrue(holdsText(sent, INCOMING_TRACE));
        assert.isTrue(holdsText(sent, `"parent_span_id":"${INCOMING_SPAN}"`));
        assert.isTrue(holdsText(sent, '"environment":"prod"'));
      });
    });

    it.effect('samples a deferred trace by the draw its baggage names, and by a draw of its own where that is no decimal number', () => {
      return Effect.gen(function* () {
        const counts = yield* Effect.forEach(
          ['0.000000001', '1e-9', '0x0', '0b0', '1.5', ''],
          Effect.fnUntraced(function* (sampleRand) {
            const incoming = Headers.fromInput({
              baggage: `sentry-trace_id=${INCOMING_TRACE},sentry-public_key=upstream,sentry-sample_rand=${sampleRand}`,
              'sentry-trace': `${INCOMING_TRACE}-${INCOMING_SPAN}`,
            });

            // A rate no draw of its own falls below, but for one in a hundred million.
            const { sent } = yield* runWithSentry(checkout.pipe(continueTrace(incoming)), {
              tracesSampleRate: 1e-8,
            });

            return sent.length;
          }),
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(counts, [1, 1, 0, 0, 0, 0]);
      });
    });

    it.effect('drops the trace the incoming headers did not sample', () => {
      return Effect.gen(function* () {
        const incoming = Headers.fromInput({
          'sentry-trace': `${INCOMING_TRACE}-${INCOMING_SPAN}-0`,
        });

        const { sent } = yield* runWithSentry(checkout.pipe(continueTrace(incoming)), {
          tracesSampleRate: 1,
        });

        assert.strictEqual(sent.length, 0);
      });
    });

    it.effect('starts a trace of its own without valid incoming headers', () => {
      return Effect.gen(function* () {
        const incoming = Headers.fromInput({
          'sentry-trace': 'not-a-trace',
        });

        const { sent } = yield* runWithSentry(checkout.pipe(continueTrace(incoming)), {
          tracesSampleRate: 1,
        });

        assert.strictEqual(sent.length, 1);
        assert.isFalse(holdsText(sent, INCOMING_TRACE));
      });
    });
  });

  describe('traceHeaders', () => {
    it.effect('answers the headers of the current span, with the trace sampled by the traces sample rate', () => {
      return Effect.gen(function* () {
        const { value } = yield* runWithSentry(traceHeaders.pipe(Effect.withSpan('checkout')), {
          environment: 'test',
          tracesSampleRate: 1,
        });

        assert.isTrue(Option.isSome(value));
        assert.isTrue(pipe(Option.getOrThrow(value).sentryTrace, String.endsWith('-1')));
        assert.isTrue(pipe(Option.getOrThrow(Option.getOrThrow(value).baggage), String.includes('sentry-environment=test')));
      });
    });

    it.effect('answers none outside a span', () => {
      return Effect.gen(function* () {
        const { value } = yield* runWithSentry(traceHeaders);

        assert.isTrue(Option.isNone(value));
      });
    });

    it.effect('answers none without the layer', () => {
      return Effect.gen(function* () {
        const headers = yield* traceHeaders.pipe(Effect.withSpan('checkout'));

        assert.isTrue(Option.isNone(headers));
      });
    });
  });

  describe('withTracePropagation', () => {
    it.effect('adds the trace headers to a request to a propagation target only', () => {
      return Effect.gen(function* () {
        const recording = yield* makeRecordingClient();

        yield* runWithSentry(Effect.andThen(recording.client.execute(HttpClientRequest.get('https://api.example.com/orders')), recording.client.execute(HttpClientRequest.get('https://cdn.example.com/logo.png'))).pipe(Effect.withSpan('checkout')), {
          tracePropagationTargets: ['api.example.com', /^https:\/\/internal\./u],
          tracesSampleRate: 1,
        });

        const [target, other] = yield* recording.headers;

        assert.isTrue(Option.isSome(Headers.get(target ?? Headers.empty, 'sentry-trace')));
        assert.isTrue(Option.isSome(Headers.get(target ?? Headers.empty, 'baggage')));
        assert.isTrue(Option.isNone(Headers.get(other ?? Headers.empty, 'sentry-trace')));
      });
    });

    it.effect('sends a request unchanged without the layer', () => {
      return Effect.gen(function* () {
        const recording = yield* makeRecordingClient();

        yield* recording.client.execute(HttpClientRequest.get('https://api.example.com/orders')).pipe(Effect.withSpan('checkout'));

        const [sent] = yield* recording.headers;

        assert.isTrue(Option.isNone(Headers.get(sent ?? Headers.empty, 'sentry-trace')));
      });
    });
  });

  describe('the transactions', () => {
    it.effect('keeps at most 1000 child spans of a transaction', () => {
      return Effect.gen(function* () {
        const steps = Effect.replicateEffect(Effect.withSpan(Effect.void, 'step'), 1001, {
          concurrency: 1,
        });

        const { sent } = yield* runWithSentry(Effect.withSpan(steps, 'import'), {
          tracesSampleRate: 1,
        });

        assert.strictEqual(countOf(sent, '"description":"step"'), 1000);
      });
    });
  });
});
