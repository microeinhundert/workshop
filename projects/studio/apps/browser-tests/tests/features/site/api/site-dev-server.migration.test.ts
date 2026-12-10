import { NodeHttpClient, NodeHttpServer } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Context, Effect, Layer, Number, Ref } from 'effect';
import { HttpRouter, HttpServer, HttpServerResponse } from 'effect/http';

import { migrateDatabase } from '#src/features/site/api/site-dev-server.ts';

/**
 * How many times the Site's migration route was asked, and how many asks it refuses before it answers.
 */
class Asks extends Context.Service<Asks, Ref.Ref<number>>()('@microeinhundert/studio-browser-tests/tests/features/site/api/site-dev-server.migration.test/Asks') {}

/**
 * The refusals before the route answers 200: a dev server that answered its first request but is still loading or
 * reloading its Worker refuses the first calls of the route.
 */
const REFUSALS = 2;

/**
 * A stand-in for the Site's migration route that answers 503 to its first calls, then 200.
 */
const migrationRoute = HttpRouter.add(
  'POST',
  '/admin/migrate',
  Effect.gen(function* () {
    const asks = yield* Asks;

    const asked = yield* Ref.updateAndGet(asks, Number.increment);

    return HttpServerResponse.empty({
      status: asked > REFUSALS ? 200 : 503,
    });
  }),
);

/**
 * The stand-in on a test server, with a client the dev server's own requests go through.
 */
const migrationServer = HttpRouter.serve(migrationRoute, {
  disableListenLog: true,
  disableLogger: true,
}).pipe(Layer.provideMerge(Layer.mergeAll(NodeHttpServer.layerTest, NodeHttpClient.layerUndici, Layer.effect(Asks, Ref.make(0)))));

layer(migrationServer, {
  excludeTestServices: true,
})('Migrating the Site dev server database', (it) => {
  it.effect('asks again while the route refuses, until the database is migrated', () => {
    return Effect.gen(function* () {
      const origin = yield* HttpServer.addressFormattedWith(Effect.succeed);
      const output = yield* Ref.make<readonly string[]>([]);

      yield* migrateDatabase(origin, output);

      const asks = yield* Asks;

      const asked = yield* Ref.get(asks);

      assert.strictEqual(asked, REFUSALS + 1);
    });
  });
});
