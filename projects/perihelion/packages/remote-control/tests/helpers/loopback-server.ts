import { NodeHttpServer } from '@effect/platform-node';
import { Context, Effect, Layer } from 'effect';
import { HttpRouter, HttpServer, type HttpServerRequest, type HttpServerResponse } from 'effect/http';
import { NetAddress } from 'effect/net';

/**
 * A server of the test's own on a free loopback port, answering every request with the handler; its port.
 */
export const servedOnLoopback = Effect.fnUntraced(function* (handler: (request: HttpServerRequest.HttpServerRequest) => Effect.Effect<HttpServerResponse.HttpServerResponse>) {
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
