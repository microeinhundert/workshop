import { createServer } from 'node:http';

import { NodeHttpServer, NodeRuntime } from '@effect/platform-node';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Config, Effect, Layer, Option } from 'effect';
import { HttpRouter, type HttpServerRequest, HttpServerResponse } from 'effect/http';

/**
 * The pages of the fixture site: a clean page, one that throws, one whose image is missing, and one with an
 * accessibility problem (an image without a text alternative).
 */
const PAGES = LookupTable.make({
  '/': '<!doctype html><html lang="en"><head><title>Clean</title></head><body><main><h1>Clean</h1></main></body></html>',
  '/inaccessible': '<!doctype html><html lang="en"><head><title>Inaccessible</title></head><body><main><h1>Inaccessible</h1><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></main></body></html>',
  '/missing-image': '<!doctype html><html lang="en"><head><title>Missing image</title></head><body><main><h1>Missing image</h1><img alt="Missing" src="/missing.png"></main></body></html>',
  '/throws': '<!doctype html><html lang="en"><head><title>Throws</title></head><body><main><h1>Throws</h1></main><script>throw new Error("fixture failure")</script></body></html>',
});

/**
 * The page of a request's path, or 404 for any other path.
 */
const answer = (request: HttpServerRequest.HttpServerRequest) => {
  return Effect.succeed(
    Option.match(PAGES.lookup(request.url), {
      onNone: () => {
        return HttpServerResponse.text('Not found', {
          status: 404,
        });
      },
      onSome: HttpServerResponse.html,
    }),
  );
};

/**
 * The fixture site, served on the port of `PORT` until the process is stopped: the start command of the tests of
 * `check`.
 */
const site = HttpRouter.serve(HttpRouter.add('GET', '*', answer), {
  disableListenLog: true,
  disableLogger: true,
}).pipe(
  Layer.provide(
    NodeHttpServer.layerConfig(createServer, {
      port: Config.Port('PORT'),
    }),
  ),
);

NodeRuntime.runMain(Layer.launch(site));
