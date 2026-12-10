import { NodeHttpClient, NodeHttpServer } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Context, Effect, Layer, Number, Ref } from 'effect';
import { HttpRouter, HttpServer, HttpServerResponse } from 'effect/http';

import { migrateDatabase } from '#src/features/site/api/site-dev-server.ts';

/**
 * How many times the Site's migration route was asked.
 */
class Asks extends Context.Service<Asks, Ref.Ref<number>>()('@microeinhundert/studio-browser-tests/tests/features/site/api/site-dev-server.migration-refused.test/Asks') {}

/**
 * A stand-in for the Site's migration route that refuses the migration token, as a route given the wrong token does.
 */
const refusingRoute = HttpRouter.add(
  'POST',
  '/admin/migrate',
  Effect.gen(function* () {
    const asks = yield* Asks;

    yield* Ref.update(asks, Number.increment);

    return HttpServerResponse.empty({
      status: 403,
    });
  }),
);

/**
 * The stand-in on a test server, with a client the dev server's own requests go through.
 */
const refusingServer = HttpRouter.serve(refusingRoute, {
  disableListenLog: true,
  disableLogger: true,
}).pipe(Layer.provideMerge(Layer.mergeAll(NodeHttpServer.layerTest, NodeHttpClient.layerUndici, Layer.effect(Asks, Ref.make(0)))));

layer(refusingServer, {
  excludeTestServices: true,
})('Migrating the Site dev server database when the route refuses it', (it) => {
  it.effect('fails at the first refusal that is not transient, naming the answer', () => {
    return Effect.gen(function* () {
      const origin = yield* HttpServer.addressFormattedWith(Effect.succeed);
      const output = yield* Ref.make<readonly string[]>([]);

      const failure = yield* Effect.flip(migrateDatabase(origin, output));

      const asks = yield* Asks;

      const asked = yield* Ref.get(asks);

      assert.strictEqual(asked, 1);
      assert.include(failure.message, '403');
    });
  });
});
