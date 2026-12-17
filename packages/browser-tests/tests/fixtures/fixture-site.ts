import { NodeHttpServer } from '@effect/platform-node';
import { Context, Effect, Layer, Path } from 'effect';
import { HttpServer, Url } from 'effect/http';

/**
 * A port nothing listens on: the one the system gives a test server, closed again at once.
 */
const freePort = Effect.scoped(
  Effect.gen(function* () {
    const services = yield* Layer.build(NodeHttpServer.layerTest);
    const server = Context.get(services, HttpServer.HttpServer);
    const url = yield* Effect.fromResult(Url.fromString(HttpServer.formatAddress(server.address)));

    return url.port;
  }),
);

/**
 * What `check` needs to test the fixture site on a free port: its URL and the start command that serves it.
 */
export const fixtureSite = Effect.gen(function* () {
  const path = yield* Path.Path;
  const port = yield* freePort;
  const server = path.join(import.meta.dirname, 'site-server.ts');

  return {
    start: `PORT=${port} node --no-warnings ${server}`,
    url: `http://localhost:${port}`,
  };
});
