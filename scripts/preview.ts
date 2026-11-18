import { createServer } from 'node:http';

import { NodeHttpServer, NodeRuntime } from '@effect/platform-node';
import { Config, Console, Layer } from 'effect';
import { HttpEffect, HttpServer } from 'effect/http';

import worker from '../worker/index.js';
import { MemoryBucket } from './lib/memory-bucket.ts';

/**
 * Port the preview server listens on when `PORT` is not set.
 */
const DEFAULT_PORT = 3000;

/**
 * Loopback host, so the unauthenticated preview is never reachable from the network.
 */
const PREVIEW_HOST = '127.0.0.1';

/**
 * User id injected into every request, standing in for the identity header the hosting platform sets.
 */
const PREVIEW_USER = 'preview-user';

/**
 * Worker bindings for the preview: an in-memory bucket isolated from production that resets with the process.
 */
const ENVIRONMENT = { BUCKET: new MemoryBucket().asR2Bucket() };

/**
 * Forwards one request to the bundled Worker as the preview user.
 */
const forwardToWorker = async (request: Request) => {
  const headers = new Headers(request.headers);
  headers.set('oai-authenticated-user-id', PREVIEW_USER);

  return await worker.fetch(new Request(request, { headers }), ENVIRONMENT);
};

/**
 * Node HTTP server on the loopback host, listening on `PORT` or {@link DEFAULT_PORT}.
 */
const PREVIEW_SERVER = NodeHttpServer.layerConfig(createServer, {
  host: Config.succeed(PREVIEW_HOST),
  port: Config.Port('PORT').pipe(Config.withDefault(DEFAULT_PORT)),
});

/**
 * Serves the Worker's fetch handler and prints the local address once the server listens.
 */
const PREVIEW = HttpServer.serve(HttpEffect.fromWebHandler(forwardToWorker)).pipe(
  Layer.merge(
    Layer.effectDiscard(
      HttpServer.addressFormattedWith((address) => {
        return Console.log(`Local: ${address}`);
      }),
    ),
  ),
  Layer.provide(PREVIEW_SERVER),
);

NodeRuntime.runMain(Layer.launch(PREVIEW));
