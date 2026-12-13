import { createServer } from 'node:http';

import { NodeHttpServer } from '@effect/platform-node';
import { Effect, Layer } from 'effect';
import { HttpServer, type HttpServerRequest, type HttpServerResponse } from 'effect/http';
import { NetAddress } from 'effect/net';

/**
 * The loopback address the servers listen on, which a Worker in workerd reaches without DNS or a proxy.
 */
export const LOOPBACK = '127.0.0.1';

/**
 * Serves the app on a free port of {@link LOOPBACK} until the scope closes, and returns the port. The app runs
 * interruptibly and the server skips its graceful wait for open connections, so closing the scope interrupts the
 * requests in flight at once instead of waiting for them.
 */
export const serveOnLoopback = Effect.fnUntraced(function* <Failure, Requirements>(app: Effect.Effect<HttpServerResponse.HttpServerResponse, Failure, HttpServerRequest.HttpServerRequest | Requirements>) {
  const context = yield* HttpServer.serve(Effect.interruptible(app)).pipe(
    Layer.provideMerge(
      NodeHttpServer.layer(createServer, {
        disablePreemptiveShutdown: true,
        host: LOOPBACK,
        port: 0,
      }),
    ),
    Layer.build,
  );

  const { address } = yield* HttpServer.HttpServer.pipe(Effect.provide(context));

  if (!NetAddress.isInetAddress(address)) {
    return yield* Effect.die('A TCP listener has an internet address.');
  }

  return address.port;
});
