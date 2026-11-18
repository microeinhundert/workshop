import { Effect } from 'effect';
import { vi } from 'vite-plus/test';

import { type Dependencies, studioLayer } from '@/app/studio-layer';
import { CompositionService, type Studio } from '@/app/studio-service';
import { Composition } from '@/features/drafts/model/composition';
import { BulkGeneration } from '@/features/generations/model/bulk-generation';
import { Generation } from '@/features/generations/model/generation';
import type { GenerationRecord } from '@/features/generations/model/ports';
import { GenerationRef } from '@/shared/model/identity';
import type { ImageGenerator, StoredAsset } from '@/shared/model/ports';
import type { CompositionRecord, ImageBytes } from '@/shared/model/types';

import { run } from './effects.ts';
import { caption, layout, png } from './images.ts';

type StudioOperations = {
  [Name in keyof Studio]: Studio[Name] extends (...args: infer Args) => Effect.Effect<infer Success, infer _Failure, infer _Requirements> ? (...args: Args) => Promise<Success> : never;
};

const FIXED_TIMESTAMP = '2026-11-15T00:00:00.000Z';

const PNG_MIME = 'image/png';

const unexpected = () => {
  return Effect.die('Unexpected test port operation');
};

const recordKey = (ref: GenerationRef) => {
  return JSON.stringify(ref);
};

const copyRecord = (record: GenerationRecord): GenerationRecord => {
  if (record.isBulk) {
    return new BulkGeneration(record.toJSON());
  }
  return new Generation(record.toJSON());
};

const storedAsset = (image: ImageBytes): StoredAsset => {
  return {
    body: image.data,
    mime: image.mime,
    readBytes: () => {
      return Effect.succeed(image.data);
    },
    size: image.data.length,
  };
};

const createGenerator = (bytes: Uint8Array) => {
  return {
    download: vi.fn<ImageGenerator['download']>(() => {
      return Effect.succeed({ data: bytes, mime: PNG_MIME });
    }),
    poll: vi.fn<ImageGenerator['poll']>(() => {
      return Effect.succeed({ result: { sample: 'test-result' }, status: 'Ready' });
    }),
    recoverUrl: () => {
      return Effect.succeed(null);
    },
    submit: vi.fn<ImageGenerator['submit']>(() => {
      return Effect.succeed({ polling_url: 'test-poll', status: 'Pending' });
    }),
    verify: () => {
      return Effect.void;
    },
  };
};

const createCompositions = (drafts: Map<string, CompositionRecord>): Dependencies['compositions'] => {
  return {
    get: (id) => {
      return Effect.sync(() => {
        const record = drafts.get(id);
        if (record === undefined) {
          return null;
        }
        return new Composition(record);
      });
    },
    list: () => {
      return Effect.sync(() => {
        return [...drafts.values()].map((record) => {
          return new Composition(record);
        });
      });
    },
    markSubmitted: (id, requestId, now) => {
      return Effect.sync(() => {
        const record = drafts.get(id);
        if (record !== undefined) {
          drafts.set(id, { ...record, lastJob: requestId, updated: now });
        }
      });
    },
    save: (draft) => {
      return Effect.sync(() => {
        drafts.set(draft.id, draft.toJSON());
      });
    },
  };
};

const createGenerations = (jobs: Map<string, GenerationRecord>): Dependencies['generations'] => {
  const visibleCopies = (include: (job: GenerationRecord) => boolean) => {
    return [...jobs.values()]
      .filter((job) => {
        return include(job) && !job.deleted;
      })
      .map(copyRecord);
  };
  return {
    claim: (job) => {
      return Effect.sync(() => {
        if (jobs.has(recordKey(job.ref))) {
          return false;
        }
        jobs.set(recordKey(job.ref), copyRecord(job));
        return true;
      });
    },
    get: (ref) => {
      return Effect.sync(() => {
        const job = jobs.get(recordKey(ref));
        if (job === undefined) {
          return null;
        }
        return copyRecord(job);
      });
    },
    list: (draftId) => {
      return Effect.sync(() => {
        const items = visibleCopies((job) => {
          return job.ref.draftId === draftId;
        });
        return { cursor: null, items };
      });
    },
    listAll: () => {
      return Effect.sync(() => {
        const items = visibleCopies(() => {
          return true;
        });
        return { cursor: null, items };
      });
    },
    save: (job) => {
      return Effect.sync(() => {
        const isRevivingDeleted = jobs.get(recordKey(job.ref))?.deleted === true && !job.deleted;
        if (isRevivingDeleted) {
          return false;
        }
        jobs.set(recordKey(job.ref), copyRecord(job));
        return true;
      });
    },
  };
};

const createImages = (images: Map<string, ImageBytes>): Dependencies['images'] => {
  return {
    get: (id) => {
      return Effect.sync(() => {
        const image = images.get(id);
        if (image === undefined) {
          return null;
        }
        return storedAsset(image);
      });
    },
    put: (id, image) => {
      return Effect.sync(() => {
        images.set(id, image);
      });
    },
  };
};

const createResults = (results: Map<string, ImageBytes>, bytes: Uint8Array): Dependencies['results'] => {
  return {
    get: (ref) => {
      return Effect.sync(() => {
        const image = results.get(recordKey(ref));
        if (image === undefined) {
          return null;
        }
        return storedAsset(image);
      });
    },
    getPreview: unexpected,
    head: (ref) => {
      return Effect.sync(() => {
        if (!results.has(recordKey(ref))) {
          return null;
        }
        return { mime: PNG_MIME, size: bytes.length };
      });
    },
    previewInfo: unexpected,
    put: (ref, image) => {
      return Effect.sync(() => {
        results.set(recordKey(ref), image);
      });
    },
    putPreview: unexpected,
    remove: (ref) => {
      return Effect.sync(() => {
        results.delete(recordKey(ref));
      });
    },
    removePreviews: unexpected,
    savePreviewInfo: unexpected,
  };
};

const createSequentialIds = () => {
  let sequence = 0;
  return {
    next: Effect.sync(() => {
      sequence += 1;
      return `id-${sequence}`;
    }),
  };
};

const createManualTime = (): Dependencies['time'] => {
  let tick = 0;
  return {
    millis: Effect.sync(() => {
      return tick;
    }),
    sleep: (ms) => {
      return Effect.sync(() => {
        tick += ms;
      });
    },
    timestamp: Effect.succeed(FIXED_TIMESTAMP),
  };
};

/** Application-level fixture with in-memory ports and spy-able provider operations. */
export const application = () => {
  const bytes = png();
  const generator = createGenerator(bytes);
  const ports = {
    chatImages: {
      download: () => {
        return Effect.succeed({ data: bytes, mime: PNG_MIME });
      },
    },
    compositions: createCompositions(new Map()),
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
    generations: createGenerations(new Map()),
    generator,
    ids: createSequentialIds(),
    images: createImages(new Map()),
    previewRenderer: { inspect: unexpected, render: unexpected },
    results: createResults(new Map(), bytes),
    time: createManualTime(),
  } satisfies Dependencies;
  const layer = studioLayer(ports);
  const app = new Proxy({} as StudioOperations, {
    get: (_target, name: keyof Studio) => {
      return async (...args: unknown[]) => {
        const program = Effect.gen(function* () {
          const service = yield* CompositionService;
          const operation = service[name] as (...input: unknown[]) => Effect.Effect<unknown, Error>;
          return yield* operation(...args);
        });
        return await run(program.pipe(Effect.provide(layer)));
      };
    },
  });

  const prepared = async () => {
    const draft = await app.create();
    for (const role of ['scene', 'person'] as const) {
      await app.attachImage(draft.id, { file: {}, role });
    }
    await app.update(draft.id, { boxes: layout(), prompt: caption });
    return { draft, ref: new GenerationRef(draft.id, 'request-1') };
  };

  const completed = async () => {
    const setup = await prepared();
    await app.generate(setup.ref);
    await app.poll(setup.ref);
    return setup;
  };

  return { app, bytes, completed, generator, ports, prepared };
};
