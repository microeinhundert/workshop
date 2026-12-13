import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Exit, Fiber, Layer, Option, Queue, Scope } from 'effect';
import { Headers, HttpClient, HttpClientRequest } from 'effect/http';
import { TestClock } from 'effect/testing';

import { FORWARD_TIMEOUT, sentryRelay } from '#src/app/vite/sentry-relay.ts';
import { sentryUpstream, stalledUpstream, UPSTREAM_RATE_LIMITS, UPSTREAM_STATUS } from '#tests/helpers/sentry-upstream.ts';

/**
 * An envelope as the Worker's Sentry client posts it.
 */
const ENVELOPE = '{"event_id":"0"}\n{"type":"log"}\n{}';

/**
 * The content type Sentry's ingestion reads an envelope with.
 */
const ENVELOPE_TYPE = 'application/x-sentry-envelope';

/**
 * Posts {@link ENVELOPE} to the given URL and returns the response's status.
 */
const postEnvelope = (url: string) => {
  return HttpClientRequest.post(url).pipe(
    HttpClientRequest.bodyText(ENVELOPE, ENVELOPE_TYPE),
    HttpClient.execute,
    Effect.map(({ status }) => {
      return status;
    }),
  );
};

layer(Layer.mergeAll(NodeServices.layer, NodeHttpClient.layerUndici))('Sentry relay', (it) => {
  it.effect("forwards a request's method, path, query, content type and body to the upstream", () => {
    return Effect.gen(function* () {
      const upstream = yield* sentryUpstream;
      const { port } = yield* sentryRelay(upstream.origin);

      yield* postEnvelope(`http://127.0.0.1:${port}/api/42/envelope/?sentry_key=k`);
      const received = yield* Queue.take(upstream.received);

      assert.deepStrictEqual(received, {
        body: ENVELOPE,
        contentType: ENVELOPE_TYPE,
        method: 'POST',
        url: '/api/42/envelope/?sentry_key=k',
      });
    });
  });

  it.effect("answers with the upstream's status", () => {
    return Effect.gen(function* () {
      const upstream = yield* sentryUpstream;
      const { port } = yield* sentryRelay(upstream.origin);

      const status = yield* postEnvelope(`http://127.0.0.1:${port}/api/42/envelope/`);

      assert.strictEqual(status, UPSTREAM_STATUS);
    });
  });

  it.effect("passes the upstream's rate limits back to the Worker's client", () => {
    return Effect.gen(function* () {
      const upstream = yield* sentryUpstream;
      const { port } = yield* sentryRelay(upstream.origin);

      const { headers } = yield* HttpClientRequest.post(`http://127.0.0.1:${port}/api/42/envelope/`).pipe(HttpClientRequest.bodyText(ENVELOPE, ENVELOPE_TYPE), HttpClient.execute);

      assert.deepStrictEqual([Headers.get(headers, 'retry-after'), Headers.get(headers, 'x-sentry-rate-limits')], [Option.some('60'), Option.some(UPSTREAM_RATE_LIMITS)]);
    });
  });

  it.effect('answers 502 when the upstream does not answer within the forward timeout', () => {
    return Effect.gen(function* () {
      const upstream = yield* stalledUpstream;
      const { port } = yield* sentryRelay(upstream.origin);

      const posted = yield* postEnvelope(`http://127.0.0.1:${port}/api/42/envelope/`).pipe(Effect.forkScoped);
      yield* Queue.take(upstream.received);
      yield* TestClock.adjust(FORWARD_TIMEOUT);
      const status = yield* Fiber.join(posted);

      assert.strictEqual(status, 502);
    });
  });

  it.effect('closes without waiting for a request still in flight', () => {
    return Effect.gen(function* () {
      const upstream = yield* stalledUpstream;
      const relayScope = yield* Scope.make();
      const { port } = yield* sentryRelay(upstream.origin).pipe(Scope.provide(relayScope));

      yield* postEnvelope(`http://127.0.0.1:${port}/api/42/envelope/`).pipe(Effect.ignore, Effect.forkScoped);
      yield* Queue.take(upstream.received);
      const closed = yield* Scope.close(relayScope, Exit.void).pipe(Effect.exit);

      assert.isTrue(Exit.isSuccess(closed));
    });
  });

  it.effect('answers 502 when the upstream cannot be reached', () => {
    return Effect.gen(function* () {
      const upstream = yield* Effect.scoped(sentryUpstream);
      const { port } = yield* sentryRelay(upstream.origin);

      const status = yield* postEnvelope(`http://127.0.0.1:${port}/api/42/envelope/`);

      assert.strictEqual(status, 502);
    });
  });
});
