import { Effect } from 'effect';
import { run } from './effects.mjs';
import { studioLayer } from '../../worker/application/layers.ts';
import { CompositionService } from '../../worker/application/composition-service.ts';
import { Composition } from '../../worker/domain/composition.ts';
import { Generation } from '../../worker/domain/generation.ts';
import { BulkGeneration } from '../../worker/domain/bulk-generation.ts';
import { GenerationRef } from '../../worker/domain/identity.ts';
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
  const copy = (job) =>
    !job
      ? null
      : job.isBulk
        ? new BulkGeneration(job.toJSON())
        : new Generation(job.toJSON());
  const asset = (image) => ({
    mime: image.mime,
    size: image.data.length,
    body: image.data,
    readBytes: () => Effect.succeed(image.data),
  });
  const generator = {
    verify: () => Effect.void,
    submit: t.mock.fn(() =>
      Effect.succeed({ status: 'Pending', polling_url: 'test-poll' }),
    ),
    poll: t.mock.fn(() =>
      Effect.succeed({ status: 'Ready', result: { sample: 'test-result' } }),
    ),
    download: t.mock.fn(() => Effect.succeed({ mime: 'image/png', data: bytes })),
    recoverUrl: () => Effect.succeed(null),
  };
  const ports = {
    ids: { next: Effect.sync(() => 'id-' + ++sequence) },
    time: {
      millis: Effect.sync(() => tick),
      timestamp: Effect.succeed('2026-11-15T00:00:00.000Z'),
      sleep: (ms) =>
        Effect.sync(() => {
          tick += ms;
        }),
    },
    compositions: {
      markSubmitted: (id, requestId, now) =>
        Effect.sync(() => {
          drafts.set(id, { ...drafts.get(id), lastJob: requestId, updated: now });
        }),
      get: (id) =>
        Effect.sync(() => (drafts.has(id) ? new Composition(drafts.get(id)) : null)),
      save: (draft) =>
        Effect.sync(() => {
          drafts.set(draft.id, draft.toJSON());
        }),
      list: () =>
        Effect.sync(() =>
          [...drafts.values()].map((record) => new Composition(record)),
        ),
    },
    generations: {
      get: (ref) => Effect.sync(() => copy(jobs.get(key(ref)))),
      save: (job) =>
        Effect.sync(() => {
          if (jobs.get(key(job.ref))?.deleted && !job.deleted) return false;
          jobs.set(key(job.ref), copy(job));
          return true;
        }),
      claim: (job) =>
        Effect.sync(() => {
          if (jobs.has(key(job.ref))) return false;
          jobs.set(key(job.ref), copy(job));
          return true;
        }),
      listAll: () =>
        Effect.sync(() => ({
          items: [...jobs.values()].filter((job) => !job.deleted).map(copy),
          cursor: null,
        })),
      list: (id) =>
        Effect.sync(() => ({
          items: [...jobs.values()]
            .filter((job) => job.ref.draftId === id && !job.deleted)
            .map(copy),
          cursor: null,
        })),
    },
    images: {
      get: (id) => Effect.sync(() => (images.has(id) ? asset(images.get(id)) : null)),
      put: (id, image) =>
        Effect.sync(() => {
          images.set(id, image);
        }),
    },
    results: {
      remove: (ref) =>
        Effect.sync(() => {
          results.delete(key(ref));
        }),
      head: (ref) =>
        Effect.sync(() =>
          results.has(key(ref)) ? { mime: 'image/png', size: bytes.length } : null,
        ),
      get: (ref) =>
        Effect.sync(() =>
          results.has(key(ref)) ? asset(results.get(key(ref))) : null,
        ),
      put: (ref, image) =>
        Effect.sync(() => {
          results.set(key(ref), image);
        }),
    },
    credentials: {
      get: () => Effect.succeed('test-key'),
      configured: () => Effect.succeed(true),
    },
    chatImages: { download: () => Effect.succeed({ mime: 'image/png', data: bytes }) },
    previewRenderer: {
      inspect: () => Effect.die('Unexpected preview'),
      render: () => Effect.die('Unexpected preview'),
    },
    generator,
  };
  const layer = studioLayer(ports);
  const operations = [
    'status',
    'create',
    'read',
    'attachImage',
    'removeReference',
    'update',
    'edit',
    'history',
    'listGenerations',
    'deleteGeneration',
    'generate',
    'generateBulk',
    'bulkStatus',
    'pollBulk',
    'deleteBulk',
    'result',
    'resultChunk',
    'download',
    'preview',
    'image',
    'connect',
    'disconnect',
    'poll',
    'waitForGeneration',
  ];
  const app = Object.fromEntries(
    operations.map((name) => [
      name,
      (...args) =>
        run(
          Effect.flatMap(CompositionService, (service) => service[name](...args)).pipe(
            Effect.provide(layer),
          ),
        ),
    ]),
  );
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
