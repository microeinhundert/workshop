import assert from 'node:assert/strict';
import { CompositionService } from '../worker/application/composition-service.js';
import { GenerationRef } from '../worker/domain/identity.js';

// Use cases run against port doubles without Workers, HTTP or BFL adapters.
const drafts = new Map(),
  jobs = new Map(),
  images = new Map(),
  results = new Map();
const key = (ref) => JSON.stringify(ref);
let sequence = 0,
  submissions = 0;
const binary = (image) => ({
  mime: image.mime,
  size: image.data.length,
  body: image.data,
  readBytes: async () => image.data,
});
const png = new Uint8Array(25);
png[0] = 137;
png[1] = 80;
new DataView(png.buffer).setUint32(16, 512);
new DataView(png.buffer).setUint32(20, 512);
const ports = {
  ids: () => 'id-' + ++sequence,
  now: () => '2026-11-15T00:00:00.000Z',
  compositions: {
    get: async (id) => drafts.get(id) || null,
    save: async (draft) => {
      drafts.set(draft.id, draft);
    },
    list: async () => [...drafts.values()],
  },
  generations: {
    get: async (ref) => jobs.get(key(ref)) || null,
    save: async (job) => {
      jobs.set(key(job.ref), job);
    },
    claim: async (job) => {
      if (jobs.has(key(job.ref))) return false;
      jobs.set(key(job.ref), job);
      return true;
    },
    list: async (id) => ({
      items: [...jobs.values()].filter((job) => job.ref.draftId === id),
      cursor: null,
    }),
  },
  images: {
    get: async (id) => (images.get(id) ? binary(images.get(id)) : null),
    put: async (id, image) => {
      images.set(id, image);
    },
  },
  results: {
    head: async (ref) =>
      results.has(key(ref)) ? { mime: 'image/png', size: png.length } : null,
    get: async (ref) => (results.has(key(ref)) ? binary(results.get(key(ref))) : null),
    put: async (ref, image) => {
      results.set(key(ref), image);
    },
  },
  credentials: { get: async () => 'test-key', configured: async () => true },
  chatImages: { download: async () => ({ mime: 'image/png', data: png }) },
  generator: {
    submit: async () => {
      submissions++;
      return { status: 'Pending', polling_url: 'test-poll' };
    },
    poll: async () => ({ status: 'Ready', result: { sample: 'test-result' } }),
    download: async () => ({ mime: 'image/png', data: png }),
  },
};
const app = new CompositionService(ports);
const draft = await app.create();
for (const role of ['scene', 'person'])
  await app.attachImage(draft.id, { role, file: { file_id: 'test-photo' } });
await app.update(draft.id, {
  prompt: 'Place the person from image 2 in the selected position in image 1.',
  boxes: [
    {
      id: 'person_1',
      from: null,
      src_bbox: null,
      tgt_bbox: [100, 200, 900, 800],
      desc: 'The person wearing a blue jacket',
    },
  ],
});
const ref = new GenerationRef(draft.id, 'request-1');
await app.generate(ref);
await app.generate(ref);
assert.equal(submissions, 1);
const completed = await app.poll(ref);
assert.ok(completed.result.available);
assert.ok(!('data' in completed.result));
const child = await app.edit(ref, 'Extend the hair to the knees');
assert.deepEqual(child.parent, ref.toJSON());
assert.notEqual(child.id, draft.id);
const original = await app.read(draft.id);
assert.equal(original.person.id, child.person.id);
assert.deepEqual(child.boxes, []);
assert.equal((await app.resultChunk(ref, 0)).next_offset, png.length);
assert.equal(submissions, 1);
console.log(
  'PASS: application ports support idempotent generation, results and edit branching without infrastructure',
);
