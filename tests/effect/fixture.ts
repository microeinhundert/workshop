import { Effect } from 'effect';
import { Composition } from '../../worker/domain/composition.ts';
import { Generation } from '../../worker/domain/generation.ts';
import { BulkGeneration } from '../../worker/domain/bulk-generation.ts';
import { GenerationRef } from '../../worker/domain/identity.ts';
import { studioLayer, type Dependencies } from '../../worker/application/layers.ts';
import { CompositionService } from '../../worker/application/composition-service.ts';
import type {
  GenerationRecord,
  ImageGenerator,
} from '../../worker/application/ports.ts';
import { systemTime } from '../../worker/adapters/outbound/polling-clock.ts';
const unexpected = () => Effect.die('Unexpected test port operation');
export function generationFixture(submit: ImageGenerator['submit']) {
  const reference = { id: 'image', mime: 'image/png', width: 256, height: 256 };
  const draft = new Composition({
    id: 'draft',
    scene: reference,
    person: reference,
    prompt:
      'A full length person standing in a softly lit garden with realistic shadows and a relaxed expression. '.repeat(
        3,
      ),
    boxes: [
      {
        id: 'person_1',
        from: 'ref_image_1',
        src_bbox: [0, 0, 1000, 1000],
        tgt_bbox: [100, 0, 900, 1000],
        desc: 'Place the person in the garden',
      },
    ],
  });
  const jobs = new Map<string, GenerationRecord>();
  const copy = (job: GenerationRecord) =>
    job.isBulk ? new BulkGeneration(job.toJSON()) : new Generation(job.toJSON());
  const bytes = new Uint8Array([1]);
  const ports: Dependencies = {
    compositions: {
      markSubmitted: () => Effect.void,
      get: () => Effect.sync(() => new Composition(draft.toJSON())),
      save: () => Effect.void,
      list: () => Effect.succeed([draft]),
    },
    generations: {
      get: (ref) =>
        Effect.sync(() => {
          const job = jobs.get(ref.requestId);
          return job ? copy(job) : null;
        }),
      claim: (job) =>
        Effect.sync(() => {
          if (jobs.has(job.ref.requestId)) return false;
          jobs.set(job.ref.requestId, copy(job));
          return true;
        }),
      save: (job) =>
        Effect.sync(() => {
          jobs.set(job.ref.requestId, copy(job));
          return true;
        }),
      list: () => Effect.succeed({ items: [], cursor: null }),
      listAll: () => Effect.succeed({ items: [], cursor: null }),
    },
    images: {
      get: () =>
        Effect.succeed({
          mime: 'image/png',
          size: 1,
          body: bytes,
          readBytes: () => Effect.succeed(bytes),
        }),
      put: unexpected,
    },
    results: {
      get: unexpected,
      head: unexpected,
      put: unexpected,
      remove: unexpected,
      getPreview: unexpected,
      putPreview: unexpected,
      previewInfo: unexpected,
      savePreviewInfo: unexpected,
      removePreviews: unexpected,
    },
    credentials: {
      get: () => Effect.succeed('test-key'),
      configured: () => Effect.succeed(true),
      save: unexpected,
      remove: unexpected,
    },
    generator: {
      submit,
      verify: unexpected,
      poll: unexpected,
      download: unexpected,
      recoverUrl: unexpected,
    },
    chatImages: { download: unexpected },
    previewRenderer: { inspect: unexpected, render: unexpected },
    time: systemTime,
    ids: { next: Effect.succeed('unused') },
  };
  const layer = studioLayer(ports);
  const ref = new GenerationRef('draft', 'request');
  const generate = Effect.flatMap(CompositionService, (service) =>
    service.generate(ref),
  ).pipe(Effect.provide(layer));
  return { jobs, generate };
}
