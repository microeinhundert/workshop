import { createServer } from 'node:http';

import { createRequestListener } from 'remix/node-fetch-server';

import worker from '../worker/index.js';
import { MemoryBucket } from './lib/memory-bucket.ts';

const DEFAULT_PORT = 3000;

const PREVIEW_HOST = '127.0.0.1';

const PREVIEW_USER = 'preview-user';

// Preview data lives in memory, isolated from production, and resets with the process.
const environment = { BUCKET: new MemoryBucket().asR2Bucket() };

const port = Number(process.env.PORT ?? DEFAULT_PORT);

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
