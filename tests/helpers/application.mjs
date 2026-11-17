import { CompositionService } from '../../worker/application/composition-service.js';
import { GenerationRef } from '../../worker/domain/identity.js';
import { png, caption, layout } from './images.mjs';

export function application(t) {
  const drafts = new Map(),
    jobs = new Map(),
    images = new Map(),
    results = new Map();
  const bytes = png();
  let sequence = 0,
    tick = 0;
  const key = (ref) => JSON.stringify(ref);
  const asset = (image) => ({
    mime: image.mime,
    size: image.data.length,
    body: image.data,
    readBytes: async () => image.data,
  });
  const generator = {
    submit: t.mock.fn(async () => ({ status: 'Pending', polling_url: 'test-poll' })),
    poll: t.mock.fn(async () => ({
      status: 'Ready',
      result: { sample: 'test-result' },
    })),
    download: t.mock.fn(async () => ({ mime: 'image/png', data: bytes })),
  };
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
        if (jobs.get(key(job.ref))?.deleted && !job.deleted) return false;
        jobs.set(key(job.ref), job);
        return true;
      },
      listAll: async () => ({
        items: [...jobs.values()].filter((job) => !job.deleted),
        cursor: null,
      }),
      claim: async (job) => {
        if (jobs.has(key(job.ref))) return false;
        jobs.set(key(job.ref), job);
        return true;
      },
      list: async (id) => ({
        items: [...jobs.values()].filter(
          (job) => job.ref.draftId === id && !job.deleted,
        ),
        cursor: null,
      }),
    },
    images: {
      get: async (id) => (images.has(id) ? asset(images.get(id)) : null),
      put: async (id, image) => {
        images.set(id, image);
      },
    },
    results: {
      remove: async (ref) => {
        results.delete(key(ref));
      },
      head: async (ref) =>
        results.has(key(ref)) ? { mime: 'image/png', size: bytes.length } : null,
      get: async (ref) => (results.has(key(ref)) ? asset(results.get(key(ref))) : null),
      put: async (ref, image) => {
        results.set(key(ref), image);
      },
    },
    credentials: { get: async () => 'test-key', configured: async () => true },
    chatImages: { download: async () => ({ mime: 'image/png', data: bytes }) },
    generator,
    pollingClock: {
      now: () => tick,
      sleep: async (milliseconds) => {
        tick += milliseconds;
      },
    },
  };
  const app = new CompositionService(ports);
  async function prepared() {
    const draft = await app.create();
    for (const role of ['scene', 'person'])
      await app.attachImage(draft.id, { role, file: {} });
    await app.update(draft.id, { prompt: caption, boxes: layout() });
    return { draft, ref: new GenerationRef(draft.id, 'request-1') };
  }
  async function completed() {
    const setup = await prepared();
    await app.generate(setup.ref);
    await app.poll(setup.ref);
    return setup;
  }
  return { app, ports, generator, bytes, prepared, completed };
}
