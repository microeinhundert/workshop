import { Effect } from 'effect';

import { studioLayer, type Dependencies } from '@/app/studio-layer';
import { CompositionService } from '@/app/studio-service';
import { Composition } from '@/features/drafts/model/composition';
import { BulkGeneration } from '@/features/generations/model/bulk-generation';
import { Generation } from '@/features/generations/model/generation';
import type { GenerationRecord } from '@/features/generations/model/ports';
import { systemTime } from '@/shared/api/system-time';
import { GenerationRef } from '@/shared/model/identity';
import type { ImageGenerator } from '@/shared/model/ports';

const unexpected = () => {
  return Effect.die('Unexpected test port operation');
};

const copy = (job: GenerationRecord) => {
  if (job.isBulk) {
    return new BulkGeneration(job.toJSON());
  }
  return new Generation(job.toJSON());
};

/** Generation use case wired to in-memory ports around a caller-supplied provider submission. */
export const generationFixture = (submit: ImageGenerator['submit']) => {
  const reference = { height: 256, id: 'image', mime: 'image/png', width: 256 };
  const draft = new Composition({
    boxes: [
      {
        desc: 'Place the person in the garden',
        from: 'ref_image_1',
        id: 'person_1',
        src_bbox: [0, 0, 1000, 1000],
        tgt_bbox: [100, 0, 900, 1000],
      },
    ],
    id: 'draft',
    person: reference,
    prompt: 'A full length person standing in a softly lit garden with realistic shadows and a relaxed expression. '.repeat(3),
    scene: reference,
  });
  const jobs = new Map<string, GenerationRecord>();
  const bytes = new Uint8Array([1]);
  const ports: Dependencies = {
    chatImages: { download: unexpected },
    compositions: {
      get: () => {
        return Effect.sync(() => {
          return new Composition(draft.toJSON());
        });
      },
      list: () => {
        return Effect.succeed([draft]);
      },
      markSubmitted: () => {
        return Effect.void;
      },
      save: () => {
        return Effect.void;
      },
    },
    credentials: {
      configured: () => {
        return Effect.succeed(true);
      },
      get: () => {
        return Effect.succeed('test-key');
      },
      remove: unexpected,
      save: unexpected,
    },
    generations: {
      claim: (job) => {
        return Effect.sync(() => {
          if (jobs.has(job.ref.requestId)) {
            return false;
          }
          jobs.set(job.ref.requestId, copy(job));
          return true;
        });
      },
      get: (ref) => {
        return Effect.sync(() => {
          const job = jobs.get(ref.requestId);
          if (job === undefined) {
            return null;
          }
          return copy(job);
        });
      },
      list: () => {
        return Effect.succeed({ cursor: null, items: [] });
      },
      listAll: () => {
        return Effect.succeed({ cursor: null, items: [] });
      },
      save: (job) => {
        return Effect.sync(() => {
          jobs.set(job.ref.requestId, copy(job));
          return true;
        });
      },
    },
    generator: {
      download: unexpected,
      poll: unexpected,
      recoverUrl: unexpected,
      submit,
      verify: unexpected,
    },
    ids: { next: Effect.succeed('unused') },
    images: {
      get: () => {
        return Effect.succeed({
          body: bytes,
          mime: 'image/png',
          readBytes: () => {
            return Effect.succeed(bytes);
          },
          size: 1,
        });
      },
      put: unexpected,
    },
    previewRenderer: { inspect: unexpected, render: unexpected },
    results: {
      get: unexpected,
      getPreview: unexpected,
      head: unexpected,
      previewInfo: unexpected,
      put: unexpected,
      putPreview: unexpected,
      remove: unexpected,
      removePreviews: unexpected,
      savePreviewInfo: unexpected,
    },
    time: systemTime,
  };
  const layer = studioLayer(ports);
  const ref = new GenerationRef('draft', 'request');
  const generate = Effect.flatMap(CompositionService, (service) => {
    return service.generate(ref);
  }).pipe(Effect.provide(layer));
  return { generate, jobs };
};
