import http from 'node:http';
import worker from '../worker/index.js';
import { MemoryBucket } from './lib/memory-bucket.mjs';

// Local preview data is isolated from production and resets with this process.
const environment = { BUCKET: new MemoryBucket() };
const port = Number(process.env.PORT || 3000);

async function handleRequest(request, response) {
  try {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);

    const headers = new Headers(request.headers);
    headers.set('oai-authenticated-user-id', 'preview-user');

    const url = new URL(request.url, `http://${request.headers.host}`);
    if (request.method === 'POST') headers.set('origin', url.origin);

    const hasBody = !['GET', 'HEAD'].includes(request.method);
    const workerRequest = new Request(url, {
      method: request.method,
      headers,
      ...(hasBody ? { body: Buffer.concat(chunks) } : {}),
    });
    const workerResponse = await worker.fetch(workerRequest, environment);

    response.writeHead(
      workerResponse.status,
      Object.fromEntries(workerResponse.headers),
    );
    response.end(Buffer.from(await workerResponse.arrayBuffer()));
  } catch (error) {
    response.writeHead(500);
    response.end(error.message);
  }
}

http.createServer(handleRequest).listen(port, '0.0.0.0');
