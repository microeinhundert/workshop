import { Effect } from 'effect';
import { vi } from 'vite-plus/test';

import { type Dependencies, studioLayer } from '@/app/studio-layer';
import { CompositionService } from '@/app/studio-service';
import { Composition } from '@/features/drafts/model/composition';
import { BulkGeneration } from '@/features/generations/model/bulk-generation';
import { Generation } from '@/features/generations/model/generation';
import type { GenerationRecord } from '@/features/generations/model/ports';
import { systemTime } from '@/shared/api/system-time';
import { GenerationRef } from '@/shared/model/identity';
import type { ImageGenerator, StoredAsset } from '@/shared/model/ports';
import type { CompositionRecord, ImageBytes } from '@/shared/model/types';

import { CAPTION, layout, png } from './images.ts';

/**
 * MIME type of every fixture image.
 */
const PNG_MIME = 'image/png';

/**
 * Port operation a use case must not reach in these tests.
 */
const unexpected = () => {
  return Effect.die('Unexpected test port operation');
};

/**
 * Map key of a generation reference.
 */
const recordKey = (ref: GenerationRef) => {
  return JSON.stringify(ref);
};

/**
 * Detached copy of a generation, as a storage round trip would return it.
 */
const copyRecord = (record: GenerationRecord): GenerationRecord => {
  if (record.isBulk) {
    return new BulkGeneration(record.toJSON());
  }

  return new Generation(record.toJSON());
};

/**
 * Stored asset view of in-memory image bytes.
 */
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

/**
 * Accepts a submission with a pending provider job.
 */
const pendingSubmission: ImageGenerator['submit'] = () => {
  return Effect.succeed({ polling_url: 'test-poll', status: 'Pending' });
};

/**
 * Provider whose operations are spies; submission defaults to an accepted pending job.
 */
const createGenerator = (bytes: Uint8Array, submit: ImageGenerator['submit']) => {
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
    submit: vi.fn<ImageGenerator['submit']>(submit),
    verify: () => {
      return Effect.void;
    },
  };
};

/**
 * In-memory draft repository.
 */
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

/**
 * Visible, detached copies of the generations a filter selects.
 */
const visibleCopies = (jobs: Map<string, GenerationRecord>, include: (job: GenerationRecord) => boolean) => {
  return [...jobs.values()]
    .filter((job) => {
      return include(job) && !job.isDeleted;
    })
    .map(copyRecord);
};

/**
 * In-memory generation repository with claim-once and tombstone semantics.
 */
const createGenerations = (jobs: Map<string, GenerationRecord>): Dependencies['generations'] => {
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
        return {
          cursor: null,
          items: visibleCopies(jobs, (job) => {
            return job.ref.draftId === draftId;
          }),
        };
      });
    },
    listAll: () => {
      return Effect.sync(() => {
        return {
          cursor: null,
          items: visibleCopies(jobs, () => {
            return true;
          }),
        };
      });
    },
    save: (job) => {
      return Effect.sync(() => {
        const isRevivingDeleted = jobs.get(recordKey(job.ref))?.isDeleted === true && !job.isDeleted;

        if (isRevivingDeleted) {
          return false;
        }

        jobs.set(recordKey(job.ref), copyRecord(job));

        return true;
      });
    },
  };
};

/**
 * In-memory reference image store.
 */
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

/**
 * In-memory result store; preview operations are out of scope for use case tests.
 */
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

/**
 * Deterministic `id-1`, `id-2`, ... identifiers.
 */
const createSequentialIds = () => {
  let sequence = 0;

  return {
    next: Effect.sync(() => {
      sequence += 1;

      return `id-${sequence}`;
    }),
  };
};

/**
 * In-memory ports around a spy-able provider; time follows Effect's Clock, so `it.effect` drives it with `TestClock`.
 */
const createPorts = (bytes: Uint8Array, submit: ImageGenerator['submit']) => {
  return {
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
    generator: createGenerator(bytes, submit),
    ids: createSequentialIds(),
    images: createImages(new Map()),
    previewRenderer: { inspect: unexpected, render: unexpected },
    results: createResults(new Map(), bytes),
    time: systemTime,
  } satisfies Dependencies;
};

/**
 * Application-level fixture: the composition use cases wired to in-memory ports.
 * `studio` resolves the service; `prepared` and `completed` set up a draft and its first generation.
 */
export const application = (submit: ImageGenerator['submit'] = pendingSubmission) => {
  const bytes = png();
  const ports = createPorts(bytes, submit);

  const studio = Effect.gen(function* () {
    return yield* CompositionService;
  }).pipe(Effect.provide(studioLayer(ports)));

  /**
   * Creates a draft with both references and a layout, ready to generate.
   */
  const prepared = Effect.gen(function* () {
    const app = yield* studio;
    const draft = yield* app.create();

    for (const role of ['scene', 'person'] as const) {
      yield* app.attachImage(draft.id, { file: {}, role });
    }

    yield* app.update(draft.id, { boxes: layout(), prompt: CAPTION });

    return { app, draft, ref: new GenerationRef(draft.id, 'request-1') };
  });

  /**
   * Prepares a draft and polls its first generation to a stored result.
   */
  const completed = Effect.gen(function* () {
    const setup = yield* prepared;
    yield* setup.app.generate(setup.ref);
    yield* setup.app.poll(setup.ref);

    return setup;
  });

  return { bytes, completed, generator: ports.generator, ports, prepared, studio };
};
