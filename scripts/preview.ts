import { createServer } from 'node:http';

import { createRequestListener } from 'remix/node-fetch-server';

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
const environment = { BUCKET: new MemoryBucket().asR2Bucket() };

/**
 * Port chosen through the `PORT` environment variable, falling back to {@link DEFAULT_PORT}.
 */
const port = Number(process.env.PORT ?? DEFAULT_PORT);

/**
 * Node HTTP server that forwards every request to the bundled Worker as the preview user.
 */
const server = createServer(
  createRequestListener(async (request) => {
    const headers = new Headers(request.headers);
    headers.set('oai-authenticated-user-id', PREVIEW_USER);

    return await worker.fetch(new Request(request, { headers }), environment);
  }),
);

server.listen(port, PREVIEW_HOST, () => {
  console.log(`Local: http://${PREVIEW_HOST}:${port}`);
});

process.once('SIGINT', () => {
  server.close();
});
