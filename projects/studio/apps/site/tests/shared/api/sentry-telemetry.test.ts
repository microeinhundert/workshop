import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { structuredLogs } from '@microeinhundert/test-kit';
import { Array, Cause, Effect, ErrorReporter, Option, Ref, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { ignoreCauseLogged } from '#src/shared/lib/logged-failures.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { bodyOf, carries, carriesItem, ENVELOPE_PATH, eventLineOf, onlyEnvelopeOf, runInRequest, WITH_DSN } from '#tests/helpers/sentry-requests.ts';

/**
 * A detail a failure may carry that must never leave the Worker.
 */
const SECRET = 'https://provider.example/prompt?key=secret';

/**
 * A defect whose message carries the {@link SECRET}.
 */
const defect = () => {
  return Cause.die(new TypeError(SECRET));
};

/**
 * The event line of an envelope, as far as the tests read it.
 */
const EnvelopeEventSchema = Schema.fromJsonString(
  Schema.Struct({
    contexts: Schema.Struct({
      trace: Schema.Struct({
        span_id: Schema.String,
        trace_id: Schema.String,
      }),
    }),
    exception: Schema.Struct({
      values: Schema.Array(
        Schema.Struct({
          type: Schema.String,
        }),
      ),
    }),
    tags: Schema.Record(Schema.String, Schema.String),
  }),
);

/**
 * Decodes the event line of an envelope.
 */
const decodeEnvelopeEvent = Schema.decodeUnknownEffect(EnvelopeEventSchema);

/**
 * Reports a defect under the request's annotations and answers the trace context of the span it ran in.
 */
const reportInSpan = Effect.gen(function* () {
  const span = yield* Effect.currentSpan;

  yield* ErrorReporter.report(defect()).pipe(
    Effect.annotateLogs({
      requestId: 'request-1',
    }),
  );

  return {
    span_id: span.spanId,
    trace_id: span.traceId,
  };
});

// A test console per case, so the misconfiguration case reads only what its own request logged.
layer(structuredLogs, {
  buildPerTest: true,
})('Sentry telemetry', (it) => {
  it.effect('sends the request span as a transaction', () => {
    return Effect.gen(function* () {
      const requests = yield* runInRequest(WITH_DSN, Effect.void);

      assert.isTrue(carries(onlyEnvelopeOf(requests, 'transaction'), '"transaction":"studio.request"'));
    });
  });

  it.effect('labels transactions, logs and errors with the configured environment', () => {
    return Effect.gen(function* () {
      const environment = {
        ...WITH_DSN,
        SENTRY_ENVIRONMENT: 'production',
      };

      const requests = yield* runInRequest(environment, Effect.logInfo('environment_check').pipe(Effect.andThen(ErrorReporter.report(defect()))));

      assert.isTrue(carries(onlyEnvelopeOf(requests, 'transaction'), '"environment":"production"'));
      assert.isTrue(carries(onlyEnvelopeOf(requests, 'event'), '"environment":"production"'));
      assert.isTrue(carries(onlyEnvelopeOf(requests, 'log'), '"sentry.environment":{"type":"string","value":"production"}'));
    });
  });

  it.effect('sends a failed span with an error status but without the message of its defect', () => {
    return Effect.gen(function* () {
      const requests = yield* runInRequest(WITH_DSN, Effect.failCause(defect()));

      const transaction = onlyEnvelopeOf(requests, 'transaction');
      assert.deepStrictEqual([carries(transaction, '"status":"internal_error"'), carries(transaction, 'provider.example')], [true, false]);
    });
  });

  it.effect('sends the logged event of a defect as a Sentry log without its message', () => {
    return Effect.gen(function* () {
      const loggedDefect = Effect.failCause(defect()).pipe(ignoreCauseLogged(Effect.logError('studio_request_defect')));

      const requests = yield* runInRequest(WITH_DSN, loggedDefect);

      const logs = onlyEnvelopeOf(requests, 'log');
      assert.deepStrictEqual([carries(logs, 'studio_request_defect'), carries(logs, 'provider.example')], [true, false]);
    });
  });

  it.effect("sends a reported defect as one event with its type, the request's tags and trace, but not its message", () => {
    return Effect.gen(function* () {
      const traces = yield* Ref.make(
        Option.none<{
          readonly span_id: string;
          readonly trace_id: string;
        }>(),
      );

      /**
       * Reports the defect and keeps the trace context of the span it ran in.
       */
      const recordTrace = Effect.gen(function* () {
        const trace = yield* reportInSpan;

        yield* Ref.set(traces, Option.some(trace));
      });

      const requests = yield* runInRequest(WITH_DSN, recordTrace);

      const envelope = onlyEnvelopeOf(requests, 'event');
      const event = yield* envelope.pipe(eventLineOf, decodeEnvelopeEvent);
      const trace = yield* Ref.get(traces);
      assertSome(trace, event.contexts.trace);
      assert.deepStrictEqual(
        {
          tags: event.tags,
          types: event.exception.values,
        },
        {
          tags: {
            requestId: 'request-1',
          },
          types: [
            {
              type: 'TypeError',
            },
          ],
        },
      );
      assert.isFalse(carries(envelope, 'provider.example'));
    });
  });

  it.effect("sends a reported defect's stack frames without their files", () => {
    return Effect.gen(function* () {
      const requests = yield* runInRequest(WITH_DSN, ErrorReporter.report(defect()));

      const envelope = onlyEnvelopeOf(requests, 'event');
      assert.deepStrictEqual([carries(envelope, '"lineno"'), carries(envelope, '"filename"')], [true, false]);
    });
  });

  it.effect('authenticates an envelope with the public key and the client name', () => {
    return Effect.gen(function* () {
      const requests = yield* runInRequest(WITH_DSN, ErrorReporter.report(defect()));

      assertSome(
        Option.map(onlyEnvelopeOf(requests, 'event'), ({ auth }) => {
          return auth;
        }),
        'Sentry sentry_version=7, sentry_key=0123456789abcdef0123456789abcdef, sentry_client=studio-site/1.0.0',
      );
    });
  });

  it.effect('sends no event for an expected Studio failure', () => {
    return Effect.gen(function* () {
      const failure = NotFoundError.make({
        message: SECRET,
      });

      const requests = yield* runInRequest(WITH_DSN, failure.pipe(Cause.fail, ErrorReporter.report));

      assert.isFalse(
        Array.some(requests(ENVELOPE_PATH), ({ init }) => {
          return carriesItem(bodyOf(init), 'event');
        }),
      );
    });
  });

  it.effect('sends nothing without a DSN', () => {
    return Effect.gen(function* () {
      const loggedDefect = Effect.failCause(defect()).pipe(ignoreCauseLogged(Effect.logError('studio_request_defect')));

      const requests = yield* runInRequest({}, loggedDefect);

      assert.deepStrictEqual(requests(''), []);
    });
  });

  it.effect('sends nothing for a malformed DSN and logs a warning that names the setting but not its value', () => {
    return Effect.gen(function* () {
      const bindings = {
        SENTRY_DSN: 'https://secret-key@sentry.example/not-a-project',
      };

      const requests = yield* runInRequest(bindings, Effect.void);

      const lines = yield* TestConsole.logLines;
      assert.deepStrictEqual(
        [requests(''), lines],
        [
          [],
          [
            {
              annotations: {
                setting: 'SENTRY_DSN',
              },
              message: 'studio_telemetry_misconfigured',
            },
          ],
        ],
      );
    });
  });
});
