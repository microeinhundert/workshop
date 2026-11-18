import { Effect } from 'effect';
import assert from 'node:assert/strict';
import worker, { createApplication } from '../../worker/index.js';
import { MemoryBucket } from '../../scripts/lib/memory-bucket.mjs';
import { png, imageFile, layout, caption } from './images.mjs';

export const origin = 'https://test.example';
export const testKey = 'bfl-test-private-key';

/** Each test owns its storage, provider state and automatically restored mocks. */
export function studio(t, options = {}) {
  const bucket = new MemoryBucket();
  const environment = { BUCKET: bucket, CREDENTIAL_ENCRYPTION_KEY: 'ab'.repeat(32) };
  const overrides = {
    ...(options.pollingClock
      ? {
          time: {
            millis: Effect.sync(() => options.pollingClock.now()),
            timestamp: Effect.sync(() => new Date().toISOString()),
            sleep: (ms) => Effect.promise(() => options.pollingClock.sleep(ms)),
          },
        }
      : {}),
    ...(options.previewRenderer ? { previewRenderer: options.previewRenderer } : {}),
  };
  const handler = Object.keys(overrides).length
    ? createApplication(environment, overrides)
    : (request) => worker.fetch(request, environment);
  const images = {
    scene: png(),
    person: png({ height: 512, color: 144 }),
    outfit: png({ color: 64 }),
    accessory: png({ color: 192 }),
  };
  const state = {
    ready: false,
    result: options.result || png({ width: 640, color: 32 }),
  };
  t.mock.method(console, 'info', () => {});
  t.mock.method(console, 'warn', () => {});
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    const value = String(url);
    const role = Object.keys(images).find(
      (role) => value === imageFile(role).download_url,
    );
    if (role) return new Response(images[role]);
    if (value === 'https://api.bfl.ai/v1/credits')
      return Response.json({ credits: 100 });
    if (value === 'https://api.bfl.ai/v1/flux-3-image')
      return Response.json({
        id: 'bfl-test',
        polling_url: 'https://api.bfl.ai/v1/get_result?id=bfl-test',
      });
    if (value === 'https://api.bfl.ai/v1/get_result?id=bfl-test')
      return Response.json(
        state.ready
          ? { status: 'Ready', result: { sample: 'https://delivery.bfl.ai/test.png' } }
          : { status: 'Pending' },
      );
    if (value === 'https://delivery.bfl.ai/test.png')
      return new Response(state.result, {
        headers: { 'content-type': 'image/png' },
      });
    assert.fail(`Unexpected test network request: ${value}`);
  });
  const requests = (suffix) =>
    fetch.mock.calls.filter((call) => String(call.arguments[0]).includes(suffix));

  function request(
    path,
    {
      method = 'POST',
      body,
      user = 'alice',
      requestOrigin = origin,
      headers: extraHeaders = {},
    } = {},
  ) {
    const headers = {
      ...(body instanceof FormData
        ? {}
        : {
            'content-type':
              body instanceof URLSearchParams
                ? 'application/x-www-form-urlencoded;charset=UTF-8'
                : 'application/json',
          }),
      origin: requestOrigin,
      ...extraHeaders,
    };
    if (user) headers['oai-authenticated-user-id'] = user;
    return handler(
      new Request(origin + path, {
        method,
        headers,
        ...(body === undefined
          ? {}
          : {
              body:
                body instanceof URLSearchParams || body instanceof FormData
                  ? body
                  : JSON.stringify(body),
            }),
      }),
    );
  }
  async function api(name, args = {}, user = 'alice') {
    const response = await request('/api/tool', {
      body: { name, arguments: args },
      user,
    });
    return { status: response.status, body: await response.json() };
  }
  async function tool(name, args = {}, user = 'alice') {
    const response = await api(name, args, user);
    assert.equal(
      response.status,
      200,
      `Fixture setup failed: ${JSON.stringify(response)}`,
    );
    return response.body;
  }
  async function rpc(method, params = {}, user = 'alice') {
    const response = await request('/mcp', {
      body: { jsonrpc: '2.0', id: 1, method, params },
      user,
    });
    return response.json();
  }
  const call = async (name, args = {}, user = 'alice') =>
    (await rpc('tools/call', { name, arguments: args }, user)).result;
  async function connect() {
    const response = await request('/api/connect', { body: { key: testKey } });
    assert.equal(response.ok, true, 'Could not configure fixture credentials');
  }
  const attach = (id, role) =>
    tool('compose_attach_image', { draft_id: id, role, file: imageFile(role) });
  const attachReference = (
    id,
    key = 'outfit',
    purpose = 'Use the clothing cut and fabric',
    fileRole = 'outfit',
  ) =>
    tool('compose_attach_image', {
      draft_id: id,
      role: 'reference',
      reference_key: key,
      purpose,
      file: imageFile(fileRole),
    });
  async function draftWithImages() {
    const draft = await tool('compose_create');
    await attach(draft.id, 'scene');
    return attach(draft.id, 'person');
  }
  async function prepared() {
    await connect();
    const draft = await draftWithImages();
    await tool('compose_update', {
      draft_id: draft.id,
      boxes: layout(),
      prompt: caption,
    });
    return { draft, ref: { draft_id: draft.id, request_id: 'request-1' } };
  }
  async function submitted() {
    const setup = await prepared();
    await tool('compose_generate', setup.ref);
    return setup;
  }
  async function completed() {
    const setup = await submitted();
    state.ready = true;
    await tool('compose_poll', setup.ref);
    return setup;
  }
  return {
    bucket,
    images,
    state,
    fetch,
    requests,
    request,
    api,
    tool,
    rpc,
    call,
    connect,
    attach,
    draftWithImages,
    attachReference,
    prepared,
    submitted,
    completed,
  };
}
