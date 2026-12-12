import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { bodyText, createRequests, type RequestsMatching, respondWith, structuredLogs, stubClient } from '@microeinhundert/test-kit';
import { Array, Cause, ConfigProvider, Context, Effect, ErrorReporter, Function, Layer, Option, Predicate, Ref, Result, Schema, String } from 'effect';
import { HttpClient } from 'effect/http';
import { TestConsole } from 'effect/testing';

import { sentryTelemetryLayer } from '#src/shared/api/sentry-telemetry.ts';
import { ignoreCauseLogged } from '#src/shared/lib/logged-failures.ts';
import { RequestTelemetry } from '#src/shared/lib/request-telemetry.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * A DSN of Sentry's own form, with a made-up public key.
 */
const DSN = 'https://0123456789abcdef0123456789abcdef@o1.ingest.de.sentry.io/4507';

/**
 * The bindings of a Worker that names the Sentry project of {@link DSN}.
 */
const WITH_DSN = {
  SENTRY_DSN: DSN,
};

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
 * The services the Site's platform layer hands the telemetry adapter: an HTTP client that reaches the stub.
 */
const platformServicesOf = (client: HttpClient.HttpClient) => {
  return Layer.succeed(HttpClient.HttpClient, client);
};

/**
 * Builds one request's telemetry from the Worker bindings and runs the program under its root span; the request's
 * scope closes, and the telemetry exports, when the effect ends.
 */
const inRequest = Effect.fnUntraced(function* (client: HttpClient.HttpClient, program: Effect.Effect<void, Cause.NoSuchElementError>) {
  const services = yield* sentryTelemetryLayer.pipe(Layer.provide(platformServicesOf(client)), Layer.build);
  const telemetry = yield* Context.get(services, RequestTelemetry);

  yield* program.pipe(Effect.withSpan('studio.request'), Effect.provideContext(telemetry), Effect.exit);
});

/**
 * Runs a program inside one request's telemetry with the given Worker bindings and a Sentry that accepts everything;
 * answers the requests that reached Sentry once the request's scope has closed.
 */
const runInRequest = Effect.fnUntraced(function* (bindings: { readonly [key: string]: string }, program: Effect.Effect<void, Cause.NoSuchElementError>) {
  const fetch = respondWith(() => {
    return new Response('{}');
  });

  const client = yield* stubClient(fetch.run);

  yield* inRequest(client, program).pipe(Effect.scoped, Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(bindings)));

  return createRequests(fetch);
});

/**
 * The text of the body a captured request carried.
 */
const bodyOf = (init: RequestInit | undefined) => {
  const text = bodyText(init?.body);

  if (!Predicate.isString(text)) {
    return '';
  }

  return text;
};

/**
 * The envelope endpoint of the project {@link DSN} names.
 */
const ENVELOPE_PATH = '/api/4507/envelope/';

/**
 * The kind of item an envelope carries: an error event, a transaction or a batch of logs.
 */
type ItemType = 'event' | 'log' | 'transaction';

/**
 * Whether an envelope's item header, its second line, names an item type.
 */
const carriesItem = (body: string, type: ItemType) => {
  return Array.get(String.split(body, '\n'), 1).pipe(
    Option.exists((header) => {
      return String.includes(header, `"type":"${type}"`);
    }),
  );
};

/**
 * The headers and body text of the one envelope that carried an item type.
 */
const onlyEnvelopeOf = (requests: RequestsMatching, type: ItemType) => {
  const envelopes = Array.filterMap(requests(ENVELOPE_PATH), ({ init }) => {
    const body = bodyOf(init);

    if (!carriesItem(body, type)) {
      return Result.failVoid;
    }

    return Result.succeed({
      auth: new Headers(init?.headers).get('x-sentry-auth'),
      body,
    });
  });

  assert.strictEqual(envelopes.length, 1);

  return Array.head(envelopes);
};

/**
 * Whether a request body carries a text.
 */
const carries = (
  sent: Option.Option<{
    readonly body: string;
  }>,
  text: string,
) => {
  return Option.exists(sent, ({ body }) => {
    return String.includes(body, text);
  });
};

/**
 * The event line of the envelope a request carried, or an empty text when it carried none.
 */
const eventLineOf = (
  sent: Option.Option<{
    readonly body: string;
  }>,
) => {
  return sent.pipe(
    Option.flatMap(({ body }) => {
      return Array.get(String.split(body, '\n'), 2);
    }),
    Option.getOrElse(Function.constant('')),
  );
};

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
