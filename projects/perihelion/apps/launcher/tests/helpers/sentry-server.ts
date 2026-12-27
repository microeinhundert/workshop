import { NodeHttpServer } from '@effect/platform-node';
import { Array, Context, Effect, Layer, MutableRef } from 'effect';
import { HttpRouter, HttpServer, type HttpServerRequest, HttpServerResponse } from 'effect/http';
import { NetAddress } from 'effect/net';

/**
 * A stand-in for Sentry on a free loopback port, for the scope: gives the addresses of its two projects, and every
 * envelope it was sent so far.
 */
export const sentryServer = Effect.gen(function* () {
  const envelopes = MutableRef.make<readonly string[]>([]);

  /**
   * Keeps an envelope.
   */
  const keep = Effect.fnUntraced(function* (httpServerRequest: HttpServerRequest.HttpServerRequest) {
    const text = yield* httpServerRequest.text;

    MutableRef.update(envelopes, Array.append(text));

    return HttpServerResponse.empty({
      status: 200,
    });
  });

  const services = yield* HttpRouter.serve(HttpRouter.add('*', '/*', keep), {
    disableListenLog: true,
    disableLogger: true,
  }).pipe(Layer.provideMerge(NodeHttpServer.layerTest), Layer.build);

  const { address } = Context.get(services, HttpServer.HttpServer);

  if (!NetAddress.isInetAddress(address)) {
    return yield* Effect.die('the stand-in for Sentry listens on no TCP port');
  }

  return {
    launcherAddress: `http://launcher@127.0.0.1:${address.port}/1`,
    sent: Effect.sync(() => {
      return Array.join(MutableRef.get(envelopes), '\n');
    }),
    stageAddress: `http://stage@127.0.0.1:${address.port}/2`,
  };
});
