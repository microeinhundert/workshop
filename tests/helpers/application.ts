import { Effect } from 'effect';
import { vi } from 'vite-plus/test';

import { studioLayer, type Dependencies } from '@/app/studio-layer';
import { CompositionService, type Studio } from '@/app/studio-service';
import { Composition } from '@/features/drafts/model/composition';
import { BulkGeneration } from '@/features/generations/model/bulk-generation';
import { Generation } from '@/features/generations/model/generation';
import type { GenerationRecord } from '@/features/generations/model/ports';
import { GenerationRef } from '@/shared/model/identity';
import type { StoredAsset } from '@/shared/model/ports';
import type { CompositionRecord, ImageBytes } from '@/shared/model/types';

import { run } from './effects.ts';
import { caption, layout, png } from './images.ts';

type StudioOperations = {
  [Name in keyof Studio]: Studio[Name] extends (...args: infer Args) => Effect.Effect<infer A, infer _E, infer _R> ? (...args: Args) => Promise<A> : never;
};

const FIXED_TIMESTAMP = '2026-11-15T00:00:00.000Z';

function unexpected() {
  return Effect.die('Unexpected test port operation');
}

function copy(record: GenerationRecord | undefined): GenerationRecord | null {
  if (record === undefined) {
    return null;
  }
  return record.isBulk ? new BulkGeneration(record.toJSON()) : new Generation(record.toJSON());
}

function storedAsset(image: ImageBytes): StoredAsset {
  return {
    body: image.data,
    mime: image.mime,
    readBytes: () => {
      return Effect.succeed(image.data);
    },
    size: image.data.length,
  };
}

/** Application-level fixture with in-memory ports and spy-able provider operations. */
export function application() {
  const drafts = new Map<string, CompositionRecord>();
  const jobs = new Map<string, GenerationRecord>();
  const images = new Map<string, ImageBytes>();
  const results = new Map<string, ImageBytes>();
  const bytes = png();
  let sequence = 0;
  let tick = 0;
  const key = (ref: GenerationRef) => {
    return JSON.stringify(ref);
  };
  const generator = {
    download: vi.fn(() => {
      return Effect.succeed({ data: bytes, mime: 'image/png' });
    }),
    poll: vi.fn(() => {
      return Effect.succeed({ result: { sample: 'test-result' }, status: 'Ready' });
    }),
    recoverUrl: () => {
      return Effect.succeed(null);
    },
    submit: vi.fn(() => {
      return Effect.succeed({ polling_url: 'test-poll', status: 'Pending' });
    }),
    verify: () => {
      return Effect.void;
    },
  };
  const ports = {
    chatImages: {
      download: () => {
        return Effect.succeed({ data: bytes, mime: 'image/png' });
      },
    },
    compositions: {
      get: (id: string) => {
        return Effect.sync(() => {
          const record = drafts.get(id);
          return record === undefined ? null : new Composition(record);
        });
      },
      list: () => {
        return Effect.sync(() => {
          return [...drafts.values()].map((record) => {
            return new Composition(record);
          });
        });
      },
      markSubmitted: (id: string, requestId: string, now: string) => {
        return Effect.sync(() => {
          const record = drafts.get(id);
          if (record !== undefined) {
            drafts.set(id, { ...record, lastJob: requestId, updated: now });
          }
        });
      },
      save: (draft: Composition) => {
        return Effect.sync(() => {
          drafts.set(draft.id, draft.toJSON());
        });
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
      claim: (job: GenerationRecord) => {
        return Effect.sync(() => {
          if (jobs.has(key(job.ref))) {
            return false;
          }
          jobs.set(key(job.ref), copy(job) ?? job);
          return true;
        });
      },
      get: (ref: GenerationRef) => {
        return Effect.sync(() => {
          return copy(jobs.get(key(ref)));
        });
      },
      list: (id: string) => {
        return Effect.sync(() => {
          return {
            cursor: null,
            items: [...jobs.values()]
              .filter((job) => {
                return job.ref.draftId === id && !job.deleted;
              })
              .flatMap((job) => {
                return copy(job) ?? [];
              }),
          };
        });
      },
      listAll: () => {
        return Effect.sync(() => {
          return {
            cursor: null,
            items: [...jobs.values()]
              .filter((job) => {
                return !job.deleted;
              })
              .flatMap((job) => {
                return copy(job) ?? [];
              }),
          };
        });
      },
      save: (job: GenerationRecord) => {
        return Effect.sync(() => {
          if (jobs.get(key(job.ref))?.deleted === true && !job.deleted) {
            return false;
          }
          jobs.set(key(job.ref), copy(job) ?? job);
          return true;
        });
      },
    },
    generator,
    ids: {
      next: Effect.sync(() => {
        sequence += 1;
        return `id-${sequence}`;
      }),
    },
    images: {
      get: (id: string) => {
        return Effect.sync(() => {
          const image = images.get(id);
          return image === undefined ? null : storedAsset(image);
        });
      },
      put: (id: string, image: ImageBytes) => {
        return Effect.sync(() => {
          images.set(id, image);
        });
      },
    },
    previewRenderer: { inspect: unexpected, render: unexpected },
    results: {
      get: (ref: GenerationRef) => {
        return Effect.sync(() => {
          const image = results.get(key(ref));
          return image === undefined ? null : storedAsset(image);
        });
      },
      getPreview: unexpected,
      head: (ref: GenerationRef) => {
        return Effect.sync(() => {
          return results.has(key(ref)) ? { mime: 'image/png', size: bytes.length } : null;
        });
      },
      previewInfo: unexpected,
      put: (ref: GenerationRef, image: ImageBytes) => {
        return Effect.sync(() => {
          results.set(key(ref), image);
        });
      },
      putPreview: unexpected,
      remove: (ref: GenerationRef) => {
        return Effect.sync(() => {
          results.delete(key(ref));
        });
      },
      removePreviews: unexpected,
      savePreviewInfo: unexpected,
    },
    time: {
      millis: Effect.sync(() => {
        return tick;
      }),
      sleep: (ms: number) => {
        return Effect.sync(() => {
          tick += ms;
        });
      },
      timestamp: Effect.succeed(FIXED_TIMESTAMP),
    },
  } satisfies Dependencies;
  const layer = studioLayer(ports);
  const app = new Proxy({} as StudioOperations, {
    get: (_target, name: keyof Studio) => {
      return async (...args: unknown[]) => {
        return await run(
          Effect.flatMap(CompositionService, (service) => {
            const operation = service[name] as (...input: unknown[]) => Effect.Effect<unknown, unknown>;
            return operation(...args);
          }).pipe(Effect.provide(layer)),
        );
      };
    },
  });
  async function prepared() {
    const draft = await app.create();
    for (const role of ['scene', 'person'] as const) {
      await app.attachImage(draft.id, { file: {}, role });
    }
    await app.update(draft.id, { boxes: layout(), prompt: caption });
    return { draft, ref: new GenerationRef(draft.id, 'request-1') };
  }
  async function completed() {
    const setup = await prepared();
    await app.generate(setup.ref);
    await app.poll(setup.ref);
    return setup;
  }
  return { app, bytes, completed, generator, ports, prepared };
}
