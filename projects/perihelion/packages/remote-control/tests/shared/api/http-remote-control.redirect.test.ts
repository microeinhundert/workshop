import { NodeHttpServer } from '@effect/platform-node';
import { assert, describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { Array, Context, Effect, Layer, Option, Ref } from 'effect';
import { FetchHttpClient, HttpRouter, HttpServer, type HttpServerRequest, HttpServerResponse } from 'effect/http';
import { NetAddress } from 'effect/net';

import { httpRemoteControlLayer } from '#src/shared/api/http-remote-control.ts';
import { RemoteCallRefused } from '#src/shared/model/remote-control-failures.ts';
import { RemoteControl } from '#src/shared/model/remote-control.ts';

/**
 * A server of the test's own on a free loopback port, answering every request with the handler; its port.
 */
const servedOnLoopback = Effect.fnUntraced(function* (handler: (request: HttpServerRequest.HttpServerRequest) => Effect.Effect<HttpServerResponse.HttpServerResponse>) {
  const services = yield* HttpRouter.serve(HttpRouter.add('*', '/*', handler), {
    disableListenLog: true,
    disableLogger: true,
  }).pipe(Layer.provideMerge(NodeHttpServer.layerTest), Layer.build);

  const { address } = Context.get(services, HttpServer.HttpServer);

  if (!NetAddress.isInetAddress(address)) {
    return yield* Effect.die(new Error('the test server listens on no TCP port'));
  }

  return address.port;
});

describe('Remote Control over HTTP, redirected', () => {
  it.effect('follows no redirect, failing with RemoteCallRefused that names it, so the command reaches no other host', () => {
    return Effect.gen(function* () {
      const reached = yield* Ref.make<readonly string[]>([]);

      const elsewhere = yield* servedOnLoopback((request) => {
        return Ref.update(reached, Array.append(request.url)).pipe(Effect.as(HttpServerResponse.empty()));
      });

      const redirecting = yield* servedOnLoopback((request) => {
        return Effect.succeed(
          HttpServerResponse.redirect(`http://127.0.0.1:${elsewhere}${request.url}`, {
            status: 307,
          }),
        );
      });

      const services = yield* httpRemoteControlLayer({
        host: '127.0.0.1',
        httpPort: redirecting,
        webSocketPort: 1,
      }).pipe(Layer.provide(FetchHttpClient.layer), Layer.build);

      const result = yield* Context.get(services, RemoteControl)
        .send({
          body: Option.some({
            functionName: 'NextAct',
          }),
          route: '/remote/object/call',
          verb: 'PUT',
        })
        .pipe(Effect.result);

      assertFailure(
        result,
        RemoteCallRefused.make({
          message: `Remote Control answered PUT http://127.0.0.1:${redirecting}/remote/object/call with a redirect (307 to http://127.0.0.1:${elsewhere}/remote/object/call), which the client never follows.`,
          status: 307,
        }),
      );
      const reachedUrls = yield* Ref.get(reached);

      assert.deepStrictEqual(reachedUrls, []);
    });
  });
});
