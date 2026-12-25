import { assert, describe, it } from '@effect/vitest';
import { inRealTime } from '@microeinhundert/test-kit';
import { Context, Effect, Layer, Option, Ref } from 'effect';
import { FetchHttpClient, HttpServerResponse } from 'effect/http';

import { httpRemoteControlLayer } from '#src/shared/api/http-remote-control.ts';
import { RemoteControl, type RemoteRequest } from '#src/shared/model/remote-control.ts';
import { servedOnLoopback } from '#tests/helpers/loopback-server.ts';

/**
 * How a request reached the server: its framing headers and the bytes of its body.
 */
interface Framing {
  readonly bodyBytes: number;
  readonly contentLength: string | undefined;
  readonly transferEncoding: string | undefined;
}

/**
 * Sends a request through the client's HTTP connection and Node's `fetch` to a server of the test's own, and gives how
 * it arrived.
 */
const framingOf = Effect.fnUntraced(function* (request: RemoteRequest) {
  const received = yield* Ref.make<Option.Option<Framing>>(Option.none());

  const port = yield* servedOnLoopback((incoming) => {
    return Effect.gen(function* () {
      const body = yield* incoming.arrayBuffer.pipe(Effect.orDie);

      yield* Ref.set(
        received,
        Option.some({
          bodyBytes: body.byteLength,
          contentLength: incoming.headers['content-length'],
          transferEncoding: incoming.headers['transfer-encoding'],
        }),
      );

      return HttpServerResponse.empty();
    });
  });

  const services = yield* httpRemoteControlLayer({
    host: '127.0.0.1',
    httpPort: port,
    webSocketPort: 1,
  }).pipe(Layer.provide(FetchHttpClient.layer), Layer.build);

  yield* Context.get(services, RemoteControl).send(request).pipe(inRealTime('The request over loopback'));

  const framing = yield* Ref.get(received);

  return yield* Effect.fromOption(framing).pipe(Effect.orDie);
});

describe('Remote Control over HTTP, framed', () => {
  it.effect('sends a body with its length in UTF-8 bytes as Content-Length and never chunked, as the engine needs for a PUT', () => {
    return Effect.gen(function* () {
      // Two characters of two bytes each in UTF-8, so a length counted in characters would be short.
      const framing = yield* framingOf({
        body: Option.some({
          functionName: 'SetShow',
          parameters: {
            Note: 'Größe',
          },
        }),
        route: '/remote/object/call',
        verb: 'PUT',
      });

      assert.strictEqual(framing.contentLength, `${framing.bodyBytes}`);
      assert.strictEqual(framing.bodyBytes, new TextEncoder().encode('{"functionName":"SetShow","parameters":{"Note":"Größe"}}').byteLength);
      assert.isUndefined(framing.transferEncoding);
    });
  });

  it.effect('sends a GET with no body, which the engine takes without a length or with 0', () => {
    return Effect.gen(function* () {
      const framing = yield* framingOf({
        body: Option.none(),
        route: '/remote/info',
        verb: 'GET',
      });

      assert.strictEqual(framing.bodyBytes, 0);
      assert.include([undefined, '0'], framing.contentLength);
      assert.isUndefined(framing.transferEncoding);
    });
  });
});
