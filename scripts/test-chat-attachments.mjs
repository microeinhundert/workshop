import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import { MemoryBucket } from './lib/memory-bucket.mjs';

const bucket = new MemoryBucket();
const env = { BUCKET: bucket };
const origin = 'https://test.example';
const download = 'https://files.oaiusercontent.com/uploaded-photo?signature=private';
const file = { file_id: 'file-test', download_url: download };
const png = new Uint8Array(33);
png.set([137, 80, 78, 71, 13, 10, 26, 10]);
new DataView(png.buffer).setUint32(16, 512);
new DataView(png.buffer).setUint32(20, 384);
let response = () =>
  new Response(png, { headers: { 'content-type': 'application/octet-stream' } });
let fetches = 0;
const originalFetch = globalThis.fetch;
const originalInfo = console.info;
console.info = () => {};
globalThis.fetch = async (url, options) => {
  fetches++;
  // Any BFL submission, forwarded credential, or untrusted URL fails this suite.
  assert.equal(url, download);
  assert.equal(options.redirect, 'manual');
  assert.ok(options.signal);
  assert.equal(options.headers, undefined);
  return response(options);
};

async function rpc(method, params = {}, user = 'alice') {
  const headers = { 'content-type': 'application/json' };
  if (user) headers['oai-authenticated-user-id'] = user;
  const res = await worker.fetch(
    new Request(origin + '/mcp', {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
    env,
  );
  return (await res.json()).result;
}
const call = (name, args = {}, user) =>
  rpc('tools/call', { name, arguments: args }, user);
const result = (r) => {
  assert.ok(!r.isError, JSON.stringify(r));
  return r.structuredContent;
};
const error = (r, pattern) => {
  assert.equal(r.isError, true);
  assert.match(r.content[0].text, pattern);
};

try {
  const tools = (await rpc('tools/list')).tools;
  const attach = tools.find((t) => t.name === 'compose_attach_image');
  assert.deepEqual(attach._meta['openai/fileParams'], ['file']);
  assert.deepEqual(attach.inputSchema.properties.file.required, [
    'download_url',
    'file_id',
  ]);
  assert.deepEqual(Object.keys(attach.inputSchema.properties.file.properties).sort(), [
    'download_url',
    'file_id',
    'file_name',
    'mime_type',
  ]);
  assert.deepEqual(attach.inputSchema.required, ['draft_id', 'role', 'file']);
  assert.equal(attach.annotations.readOnlyHint, false);

  const draft = result(await call('compose_create'));
  for (const role of ['scene', 'person']) {
    const saved = result(
      await call('compose_attach_image', { draft_id: draft.id, role, file }),
    );
    assert.equal(saved.id, draft.id);
    assert.equal(saved[role].width, 512);
    assert.equal(saved[role].height, 384);
    assert.equal(saved[role].mime, 'image/png');
  }
  const read = result(await call('compose_read', { draft_id: draft.id }));
  assert.ok(read.images.scene.id && read.images.person.id);
  assert.notEqual(read.images.scene.id, read.images.person.id);
  assert.equal(read.images.scene.width, 512);
  assert.equal(read.images.person.height, 384);
  const stored = bucket.map.get('users/alice/images/' + read.images.person.id);
  assert.deepEqual(stored.data, png);
  // Temporary signed URLs, host file IDs and raw input metadata never become draft state.
  assert.ok(!JSON.stringify(read).includes('private'));
  assert.ok(!JSON.stringify(read).includes('file-test'));
  assert.equal(fetches, 2);

  error(
    await call(
      'compose_attach_image',
      { draft_id: draft.id, role: 'scene', file },
      'bob',
    ),
    /not found/i,
  );
  error(
    await call('compose_attach_image', { draft_id: draft.id, role: 'scene', file }, ''),
    /Sign in/,
  );
  error(
    await call('compose_attach_image', { draft_id: draft.id, role: 'wrong', file }),
    /role/,
  );
  for (const url of [
    'http://files.oaiusercontent.com/image',
    'https://127.0.0.1/image',
    'https://files.oaiusercontent.com.evil.test/image',
    'https://user:pass@files.oaiusercontent.com/image',
    'https://files.oaiusercontent.com:444/image',
    'file:///tmp/photo.png',
  ]) {
    error(
      await call('compose_attach_image', {
        draft_id: draft.id,
        role: 'scene',
        file: { ...file, download_url: url },
      }),
      /ChatGPT file/,
    );
  }
  error(
    await call('compose_attach_image', {
      draft_id: draft.id,
      role: 'scene',
      file: { file_id: 'file-test' },
    }),
    /file input/,
  );
  assert.equal(
    fetches,
    2,
    'Unauthorized drafts and untrusted inputs must not download',
  );

  for (const data of [
    '/mnt/data/photo.jpeg',
    'sediment://file',
    'data:image/png;base64,AAAA',
    '!!!!',
  ]) {
    error(
      await call('compose_upload', {
        draft_id: draft.id,
        role: 'scene',
        mime: 'image/png',
        data,
      }),
      /compose_attach_image/,
    );
  }
  result(
    await call('compose_upload', {
      draft_id: draft.id,
      role: 'scene',
      mime: 'image/png',
      data: Buffer.from(png).toString('base64'),
    }),
  );
  const before = result(await call('compose_read', { draft_id: draft.id }));

  for (const status of [302, 403, 404, 429]) {
    response = () =>
      new Response(null, { status, headers: { location: 'https://untrusted.test' } });
    error(
      await call('compose_attach_image', { draft_id: draft.id, role: 'scene', file }),
      /Attach the photo again/,
    );
  }
  response = () => {
    throw new TypeError('network detail must not leak');
  };
  error(
    await call('compose_attach_image', { draft_id: draft.id, role: 'scene', file }),
    /Attach the photo again/,
  );
  response = () =>
    new Response('<html>Not an image</html>', {
      headers: { 'content-type': 'image/png' },
    });
  error(
    await call('compose_attach_image', { draft_id: draft.id, role: 'scene', file }),
    /JPEG or PNG/,
  );
  response = () =>
    new Response(png, { headers: { 'content-length': String(10 * 1024 * 1024) } });
  error(
    await call('compose_attach_image', { draft_id: draft.id, role: 'scene', file }),
    /9 MiB/,
  );
  let cancelled = false;
  response = () =>
    new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(9 * 1024 * 1024));
          controller.enqueue(new Uint8Array(1));
        },
        cancel() {
          cancelled = true;
        },
      }),
    );
  error(
    await call('compose_attach_image', { draft_id: draft.id, role: 'scene', file }),
    /9 MiB/,
  );
  assert.equal(cancelled, true);
  const small = png.slice();
  new DataView(small.buffer).setUint32(16, 100);
  response = () => new Response(small);
  error(
    await call('compose_attach_image', { draft_id: draft.id, role: 'scene', file }),
    /256/,
  );
  const after = result(await call('compose_read', { draft_id: draft.id }));
  assert.deepEqual(
    after.scene,
    before.scene,
    'A failed download must preserve the previous scene',
  );
  assert.deepEqual(after.person, before.person);
  assert.equal((await call('compose_status')).structuredContent.connected, false);
  assert.ok(![...bucket.map.keys()].some((k) => k.includes('/jobs/')));
  console.log(
    'PASS: native chat file schema, both draft slots, byte persistence, user isolation, bounded downloads, safe failures, legacy uploads and zero BFL requests',
  );
} finally {
  globalThis.fetch = originalFetch;
  console.info = originalInfo;
}
