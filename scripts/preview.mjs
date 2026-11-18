import http from 'node:http';

import { createRequestListener } from 'remix/node-fetch-server';

import worker from '../worker/index.js';
import { MemoryBucket } from './lib/memory-bucket.mjs';

// Local preview data is isolated from production and resets with this process.
const environment = { BUCKET: new MemoryBucket() };
const port = Number(process.env.PORT || 3000);

const listener = createRequestListener((request) => {
  const headers = new Headers(request.headers);
  headers.set('oai-authenticated-user-id', 'preview-user');
  return worker.fetch(new Request(request, { headers }), environment);
});
const server = http.createServer(listener);
server.listen(port, '127.0.0.1', () => {
  console.log(`Local: http://127.0.0.1:${port}`);
});
process.once('SIGINT', () => server.close());
