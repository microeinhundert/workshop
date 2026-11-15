import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import { MemoryBucket } from './lib/memory-bucket.mjs';
const env = { BUCKET: new MemoryBucket(), CREDENTIAL_ENCRYPTION_KEY: 'ab'.repeat(32) };
const origin = 'https://test.example';
async function api(name, args = {}, user = 'alice') {
  const req = new Request(origin + '/api/tool', {
    method: 'POST',
    headers: {
      origin,
      'content-type': 'application/json',
      'oai-authenticated-user-id': user,
    },
    body: JSON.stringify({ name, arguments: args }),
  });
  const r = await worker.fetch(req, env);
  const out = await r.json();
  return { status: r.status, ...out };
}
const originalInfo = console.info;
console.info = () => {};
const realFetch = globalThis.fetch;
let submissions = 0;
let pollStatus = 'Pending';
const sentPayloads = [];
let generatedPNG;
globalThis.fetch = async (url, opts) => {
  assert.equal(opts.redirect, 'manual');
  if (String(url) === 'https://files.oaiusercontent.com/test-photo.png') {
    assert.equal(opts.headers, undefined);
    return new Response(png, { headers: { 'content-type': 'image/png' } });
  }
  if (String(url).endsWith('/credits')) return Response.json({ credits: 100 });
  if (String(url).endsWith('/flux-3-image')) {
    submissions++;
    const body = JSON.parse(opts.body);
    sentPayloads.push(body);
    const rows = JSON.parse(body.prompt.slice(body.prompt.lastIndexOf('\n') + 1));
    assert.ok(rows.length);
    assert.equal(rows[0].id, 'person_1');
    assert.equal(body.resolution, '2k');
    assert.equal(body.aspect_ratio, 'auto');
    assert.equal(body.images.length, 2);
    assert.ok(body.prompt.includes('image 1'));
    assert.ok(!/preserv|unchanged|keep the rest/i.test(body.prompt));
    return Response.json({
      id: 'bfl-test',
      polling_url: 'https://api.bfl.ai/v1/get_result?id=bfl-test',
    });
  }
  if (String(url).includes('get_result'))
    return Response.json(
      pollStatus === 'Ready'
        ? { status: 'Ready', result: { sample: 'https://delivery.bfl.ai/test.png' } }
        : { status: 'Pending' },
    );
  if (String(url) === 'https://delivery.bfl.ai/test.png') {
    assert.ok(!opts.headers?.['x-key']);
    return new Response(generatedPNG, { headers: { 'content-type': 'image/png' } });
  }
  throw Error('Unexpected fetch');
};
const missing = await worker.fetch(
  new Request(origin + '/api/tool', {
    method: 'POST',
    headers: { origin },
    body: '{}',
  }),
  env,
);
assert.equal(missing.status, 400);
let r = await worker.fetch(
  new Request(origin + '/api/connect', {
    method: 'POST',
    headers: { origin, 'oai-authenticated-user-id': 'alice' },
    body: JSON.stringify({ key: 'bfl-test-private-key' }),
  }),
  env,
);
assert.equal(r.status, 200);
assert.ok(
  !new TextDecoder()
    .decode(env.BUCKET.map.get('users/alice/credential').data)
    .includes('bfl-test-private-key'),
);
assert.equal((await api('compose_status')).connected, true);
assert.equal((await api('compose_status', {}, 'bob')).connected, false);
const d = await api('compose_create');
assert.ok(d.id);
assert.equal((await api('compose_read', { draft_id: d.id }, 'bob')).status, 400);
const png = new Uint8Array(25);
png.set([137, 80, 78, 71, 13, 10, 26, 10]);
const v = new DataView(png.buffer);
v.setUint32(16, 512);
v.setUint32(20, 512);
const file = {
  file_id: 'file-test-photo',
  download_url: 'https://files.oaiusercontent.com/test-photo.png',
};
for (const role of ['scene', 'person']) {
  const r = await api('compose_attach_image', {
    draft_id: d.id,
    role,
    file,
  });
  assert.ok(r[role]);
}
const boxes = [
  {
    id: 'person_1',
    from: 'ref_image_1',
    src_bbox: [50, 100, 950, 900],
    tgt_bbox: [100, 300, 900, 700],
    desc: 'The reference person in the measured scene position',
  },
  {
    id: 'hair_1',
    from: null,
    src_bbox: null,
    tgt_bbox: [150, 330, 850, 680],
    desc: 'Hair hanging to the knees behind the shoulders',
  },
];
await api('compose_update', {
  draft_id: d.id,
  boxes,
  prompt: 'Edit image 1 by replacing the person with the person from image 2.',
});
const args = { draft_id: d.id, request_id: 'one-request' };
await Promise.all([api('compose_generate', args), api('compose_generate', args)]);
assert.equal(submissions, 1);
await api('compose_generate', args);
assert.equal(submissions, 1);
assert.equal((await api('compose_poll', args)).status, 'Pending');
assert.equal(submissions, 1);
// Invalid layouts fail before reaching BFL; source/output roles and integer grid are enforced.
for (const invalid of [
  [],
  [{ ...boxes[0], tgt_bbox: [200, 400, 100, 700] }],
  [{ ...boxes[0], src_bbox: [0, 0, 1001, 1000] }],
  [{ ...boxes[0], from: 'ref_image_2' }],
  [{ ...boxes[0], from: null }],
  [{ ...boxes[0], tgt_bbox: [1.5, 0, 100, 100] }],
  [boxes[0], boxes[0]],
  [
    {
      id: 'keep_1',
      from: 'ref_image_0',
      src_bbox: [0, 0, 200, 200],
      tgt_bbox: [0, 0, 200, 200],
      desc: 'Preserve background',
    },
  ],
]) {
  const bad = await api('compose_update', { draft_id: d.id, boxes: invalid });
  assert.equal(bad.status, 400);
}
assert.equal(submissions, 1);
assert.equal(
  (
    await api('compose_edit', {
      draft_id: d.id,
      source_request_id: 'one-request',
      instruction: 'Make the hair knee-length',
    })
  ).status,
  400,
);
pollStatus = 'Ready';
generatedPNG = new Uint8Array(3 * 1024 * 1024);
generatedPNG.set(png);
new DataView(generatedPNG.buffer).setUint32(16, 640);
generatedPNG[24] = 42;
const ready = await api('compose_poll', args);
assert.equal(ready.status, 'Ready');
assert.equal(ready.result.available, true);
assert.equal(ready.result.size_bytes, generatedPNG.length);
assert.ok(!('data' in ready.result));
assert.ok(JSON.stringify(ready).length < 1000);
const readyAgain = await api('compose_poll', args);
assert.deepEqual(readyAgain.result, ready.result);
assert.equal(submissions, 1);
// Replacing the original draft's person must not change an existing generation's identity source.
const originalPerson = JSON.parse(
  new TextDecoder().decode(
    env.BUCKET.map.get('users/alice/jobs/' + d.id + '/one-request').data,
  ),
).input.person.id;
await api('compose_attach_image', {
  draft_id: d.id,
  role: 'person',
  file,
});
const child = await api('compose_edit', {
  draft_id: d.id,
  source_request_id: 'one-request',
  instruction: 'Extend the hair to the knees',
});
assert.ok(child.id);
assert.notEqual(child.id, d.id);
assert.equal(child.parent.request_id, 'one-request');
assert.equal(child.person.id, originalPerson);
assert.deepEqual(child.boxes, []);
const inspected = await api('compose_read', { draft_id: child.id });
assert.equal(inspected.images.scene.data, Buffer.from(generatedPNG).toString('base64'));
assert.equal(inspected.images.person.data, Buffer.from(png).toString('base64'));
assert.equal(
  (await api('compose_generate', { draft_id: child.id, request_id: 'edit-request' }))
    .status,
  400,
); // requires fresh boxes for the generated base
await api('compose_update', {
  draft_id: child.id,
  boxes,
  prompt:
    'Edit image 1 by extending hair to the knees, with the identity shown in image 2.',
});
const edited = await api('compose_generate', {
  draft_id: child.id,
  request_id: 'edit-request',
});
assert.equal(edited.status, 'Pending');
assert.equal(sentPayloads[1].images[0], Buffer.from(generatedPNG).toString('base64'));
assert.equal(sentPayloads[1].images[1], Buffer.from(png).toString('base64'));
assert.equal(submissions, 2);
const branch = await api('compose_edit', {
  draft_id: d.id,
  source_request_id: 'one-request',
  instruction: 'Change the outfit to blue linen',
});
assert.notEqual(branch.id, child.id);
assert.equal(branch.parent.draft_id, d.id);
assert.equal(
  (await api('compose_history', { draft_id: d.id })).generations[0].request_id,
  'one-request',
);
assert.equal(
  (
    await api(
      'compose_edit',
      { draft_id: d.id, source_request_id: 'one-request', instruction: 'Edit' },
      'bob',
    )
  ).status,
  400,
);
assert.equal((await api('compose_read', { draft_id: d.id })).id, d.id); // parent preserved
r = await worker.fetch(
  new Request(origin + '/api/connect', {
    method: 'POST',
    headers: { origin: 'https://evil.example', 'oai-authenticated-user-id': 'alice' },
    body: '{}',
  }),
  env,
);
assert.equal(r.status, 403);
const mcp = await worker.fetch(
  new Request(origin + '/mcp', {
    method: 'POST',
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  }),
  env,
);
const tools = (await mcp.json()).result.tools;
assert.ok(tools.length > 0);
assert.ok(tools.every((t) => !t._meta?.ui));
const resourceList = await worker.fetch(
  new Request(origin + '/mcp', {
    method: 'POST',
    body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'resources/list' }),
  }),
  env,
);
assert.deepEqual((await resourceList.json()).result.resources, []);
// A multi-megabyte result must not travel inside the polling response.
async function mcpCall(name, args, user = 'alice') {
  const r = await worker.fetch(
    new Request(origin + '/mcp', {
      method: 'POST',
      headers: { 'oai-authenticated-user-id': user },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name, arguments: args },
      }),
    }),
    env,
  );
  return r.json();
}
const smallPoll = await mcpCall('compose_poll', args);
assert.ok(JSON.stringify(smallPoll).length < 3000);
assert.ok(!smallPoll.result.content.some((c) => c.type === 'image'));
const linkResult = await mcpCall('compose_result', args);
assert.ok(linkResult.result.content.some((c) => c.type === 'resource_link'));
assert.ok(JSON.stringify(linkResult).length < 3000);
const recovered = [];
let offset = 0;
while (offset < generatedPNG.length) {
  const chunk = await mcpCall('compose_result_chunk', { ...args, offset });
  assert.ok(JSON.stringify(chunk).length < 68000);
  assert.ok(!chunk.result.content[0].text.includes('"data":'));
  const part = chunk.result.structuredContent;
  recovered.push(Buffer.from(part.data, 'base64'));
  assert.ok(part.next_offset > offset);
  offset = part.next_offset;
}
assert.deepEqual(Buffer.concat(recovered), Buffer.from(generatedPNG));
assert.equal(submissions, 2);
const privateDownload = await worker.fetch(
  new Request(origin + '/download/' + d.id + '/' + args.request_id, {
    headers: { 'oai-authenticated-user-id': 'alice' },
  }),
  env,
);
assert.equal(privateDownload.status, 200);
assert.deepEqual(
  Buffer.from(await privateDownload.arrayBuffer()),
  Buffer.from(generatedPNG),
);
const deniedDownload = await worker.fetch(
  new Request(origin + '/download/' + d.id + '/' + args.request_id, {
    headers: { 'oai-authenticated-user-id': 'bob' },
  }),
  env,
);
assert.equal(deniedDownload.status, 400);
assert.equal((await api('compose_result_chunk', { ...args, offset: -1 })).status, 400);
// Legacy Ready marker without the image: continue polling/download rather than returning empty Ready forever.
const storedKey = 'users/alice/results/' + d.id + '/' + args.request_id;
env.BUCKET.map.delete(storedKey);
const repaired = await api('compose_poll', args);
assert.equal(repaired.status, 'Ready');
assert.ok(repaired.result.available);
assert.equal(submissions, 2);
// Redirect regression: a foreign redirect never triggers another fetch or saves a key.
let redirectCalls = 0;
globalThis.fetch = async (url, opts) => {
  redirectCalls++;
  assert.equal(opts.redirect, 'manual');
  assert.equal(String(url), 'https://api.bfl.ai/v1/credits');
  return new Response(null, {
    status: 302,
    headers: { location: 'https://untrusted.example/steal' },
  });
};
const redirectResponse = await worker.fetch(
  new Request(origin + '/api/connect', {
    method: 'POST',
    headers: { origin, 'oai-authenticated-user-id': 'redirect-user' },
    body: JSON.stringify({ key: 'test-private-key' }),
  }),
  env,
);
assert.equal(redirectResponse.status, 400);
assert.match((await redirectResponse.json()).error, /unexpected redirect/);
assert.equal(redirectCalls, 1);
assert.equal(env.BUCKET.map.has('users/redirect-user/credential'), false);
globalThis.fetch = realFetch;
console.info = originalInfo;
console.log(
  'PASS: authentication, CSRF, encrypted key storage, user isolation, image slots, fixed BFL payload, concurrency idempotency, resume absence of custom UI resources, Workers manual redirects and no credential forwarding; box validation, result-based follow-ups, reference snapshots, branching history, small status responses, resumable chunk recovery and private streamed downloads.',
);
