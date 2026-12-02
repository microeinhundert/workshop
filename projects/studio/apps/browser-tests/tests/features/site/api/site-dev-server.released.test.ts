import { NodeHttpClient, NodeHttpServer } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Context, Duration, Effect, Exit, Fiber, Layer, Option, Scope } from 'effect';
import { HttpRouter, HttpServer } from 'effect/http';

import { freePort, siteOrigin } from '#src/features/site/api/free-port.ts';
import { awaitReleased } from '#src/features/site/api/site-dev-server.ts';

/**
 * How long the case waits to see the wait still running.
 */
const STILL_WAITING = Duration.millis(600);

/**
 * How soon the wait completes once nothing answers, well inside its release limit, so a wait that only ran out its
 * limit fails the case.
 */
const RELEASED_WITHIN = Duration.seconds(2);

/**
 * An HTTP server on a free port, answering 404 to everything, for as long as the layer lives.
 */
const answeringServer = HttpRouter.serve(Layer.empty, {
  disableListenLog: true,
  disableLogger: true,
}).pipe(Layer.provideMerge(NodeHttpServer.layerTest));

layer(NodeHttpClient.layerUndici, {
  excludeTestServices: true,
})('Waiting for a stopped dev server to release its port', (it) => {
  it.effect('completes at once when nothing answers at the origin', () => {
    return Effect.gen(function* () {
      const port = yield* freePort;

      const released = yield* Effect.timeoutOption(awaitReleased(siteOrigin(port)), RELEASED_WITHIN);

      assert.isTrue(Option.isSome(released));
    });
  });

  it.effect('keeps waiting while the server answers and completes once it has stopped', () => {
    return Effect.gen(function* () {
      const testScope = yield* Effect.scope;
      const scope = yield* Scope.fork(testScope);
      const services = yield* Layer.buildWithScope(answeringServer, scope);
      const origin = yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(Context.pick(HttpServer.HttpServer)(services)));

      const waiting = yield* Effect.forkChild(awaitReleased(origin));
      const early = yield* Effect.timeoutOption(Fiber.await(waiting), STILL_WAITING);

      assert.isTrue(Option.isNone(early));

      yield* Scope.close(scope, Exit.void);
      const released = yield* Effect.timeoutOption(Fiber.join(waiting), RELEASED_WITHIN);

      assert.isTrue(Option.isSome(released));
    });
  });
});
