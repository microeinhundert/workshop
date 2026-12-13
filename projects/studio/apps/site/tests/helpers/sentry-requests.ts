import { assert } from '@effect/vitest';
import { bodyText, createRequests, type RequestsMatching, respondWith, stubClient } from '@microeinhundert/test-kit';
import { Array, type Cause, ConfigProvider, Context, Effect, Function, Layer, Option, Predicate, Result, String } from 'effect';
import { HttpClient } from 'effect/http';

import { sentryTelemetryLayer } from '#src/shared/api/sentry-telemetry.ts';
import { RequestTelemetry } from '#src/shared/lib/request-telemetry.ts';

/**
 * A DSN of Sentry's own form, with a made-up public key.
 */
const DSN = 'https://0123456789abcdef0123456789abcdef@o1.ingest.de.sentry.io/4507';

/**
 * The bindings of a Worker that names the Sentry project of {@link DSN}.
 */
export const WITH_DSN = {
  SENTRY_DSN: DSN,
};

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
export const runInRequest = Effect.fnUntraced(function* (bindings: { readonly [key: string]: string }, program: Effect.Effect<void, Cause.NoSuchElementError>) {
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
export const bodyOf = (init: RequestInit | undefined) => {
  const text = bodyText(init?.body);

  if (!Predicate.isString(text)) {
    return '';
  }

  return text;
};

/**
 * The envelope endpoint of the project {@link DSN} names.
 */
export const ENVELOPE_PATH = '/api/4507/envelope/';

/**
 * The kind of item an envelope carries: an error event, a transaction or a batch of logs.
 */
export type ItemType = 'event' | 'log' | 'transaction';

/**
 * Whether an envelope's item header, its second line, names an item type.
 */
export const carriesItem = (body: string, type: ItemType) => {
  return Array.get(String.split(body, '\n'), 1).pipe(
    Option.exists((header) => {
      return String.includes(header, `"type":"${type}"`);
    }),
  );
};

/**
 * The headers and body text of the one envelope that carried an item type.
 */
export const onlyEnvelopeOf = (requests: RequestsMatching, type: ItemType) => {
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
export const carries = (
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
export const eventLineOf = (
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
