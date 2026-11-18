import { Array, Effect, MutableHashMap, Option, Ref, Result } from 'effect';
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
  return `${ref.draftId}/${ref.requestId}`;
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
 * View of the value stored under a key, or null when nothing is stored there.
 */
const lookup = <Key, Value, View>(map: MutableHashMap.MutableHashMap<Key, Value>, key: Key, view: (value: Value) => View) => {
  return Option.getOrNull(Option.map(MutableHashMap.get(map, key), view));
};

/**
 * Draft view of a stored composition record.
 */
const compositionOf = (record: CompositionRecord) => {
  return new Composition(record);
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
const createCompositions = (drafts: MutableHashMap.MutableHashMap<string, CompositionRecord>): Dependencies['compositions'] => {
  return {
    get: (id) => {
      return Effect.sync(() => {
        return lookup(drafts, id, compositionOf);
      });
    },
    list: () => {
      return Effect.sync(() => {
        return Array.map(Array.fromIterable(MutableHashMap.values(drafts)), compositionOf);
      });
    },
    markSubmitted: (id, requestId, now) => {
      return Effect.sync(() => {
        MutableHashMap.modify(drafts, id, (record) => {
          return { ...record, lastJob: requestId, updated: now };
        });
      });
    },
    save: (draft) => {
      return Effect.sync(() => {
        MutableHashMap.set(drafts, draft.id, draft.toJSON());
      });
    },
  };
};

/**
 * Visible, detached copies of the generations a filter selects.
 */
const visibleCopies = (jobs: MutableHashMap.MutableHashMap<string, GenerationRecord>, include: (job: GenerationRecord) => boolean) => {
  return Array.filterMap(Array.fromIterable(MutableHashMap.values(jobs)), (job) => {
    if (!include(job) || job.isDeleted) {
      return Result.failVoid;
    }

    return Result.succeed(copyRecord(job));
  });
};

/**
 * Single page of the visible generations a filter selects.
 */
const visiblePage = (jobs: MutableHashMap.MutableHashMap<string, GenerationRecord>, include: (job: GenerationRecord) => boolean) => {
  return Effect.sync(() => {
    return { cursor: null, items: visibleCopies(jobs, include) };
  });
};

/**
 * Stores a generation only when none is stored under its reference yet.
 */
const createClaim = (jobs: MutableHashMap.MutableHashMap<string, GenerationRecord>): Dependencies['generations']['claim'] => {
  return (job) => {
    return Effect.sync(() => {
      if (MutableHashMap.has(jobs, recordKey(job.ref))) {
        return false;
      }

      MutableHashMap.set(jobs, recordKey(job.ref), copyRecord(job));

      return true;
    });
  };
};

/**
 * Stores a generation unless that would revive a deleted one.
 */
const createSave = (jobs: MutableHashMap.MutableHashMap<string, GenerationRecord>): Dependencies['generations']['save'] => {
  return (job) => {
    return Effect.sync(() => {
      const isStoredDeleted = Option.exists(MutableHashMap.get(jobs, recordKey(job.ref)), (stored) => {
        return stored.isDeleted;
      });

      if (isStoredDeleted && !job.isDeleted) {
        return false;
      }

      MutableHashMap.set(jobs, recordKey(job.ref), copyRecord(job));

      return true;
    });
  };
};

/**
 * In-memory generation repository with claim-once and tombstone semantics.
 */
const createGenerations = (jobs: MutableHashMap.MutableHashMap<string, GenerationRecord>): Dependencies['generations'] => {
  return {
    claim: createClaim(jobs),
    get: (ref) => {
      return Effect.sync(() => {
        return lookup(jobs, recordKey(ref), copyRecord);
      });
    },
    list: (draftId) => {
      return visiblePage(jobs, (job) => {
        return job.ref.draftId === draftId;
      });
    },
    listAll: () => {
      return visiblePage(jobs, () => {
        return true;
      });
    },
    save: createSave(jobs),
  };
};

/**
 * In-memory reference image store.
 */
const createImages = (images: MutableHashMap.MutableHashMap<string, ImageBytes>): Dependencies['images'] => {
  return {
    get: (id) => {
      return Effect.sync(() => {
        return lookup(images, id, storedAsset);
      });
    },
    put: (id, image) => {
      return Effect.sync(() => {
        MutableHashMap.set(images, id, image);
      });
    },
  };
};

/**
 * Size and type of a stored result; every fixture result is the same PNG.
 */
const createHead = (results: MutableHashMap.MutableHashMap<string, ImageBytes>, bytes: Uint8Array): Dependencies['results']['head'] => {
  return (ref) => {
    return Effect.sync(() => {
      if (!MutableHashMap.has(results, recordKey(ref))) {
        return null;
      }

      return { mime: PNG_MIME, size: bytes.length };
    });
  };
};

/**
 * In-memory result store; preview operations are out of scope for use case tests.
 */
const createResults = (results: MutableHashMap.MutableHashMap<string, ImageBytes>, bytes: Uint8Array): Dependencies['results'] => {
  return {
    get: (ref) => {
      return Effect.sync(() => {
        return lookup(results, recordKey(ref), storedAsset);
      });
    },
    getPreview: unexpected,
    head: createHead(results, bytes),
    previewInfo: unexpected,
    put: (ref, image) => {
      return Effect.sync(() => {
        MutableHashMap.set(results, recordKey(ref), image);
      });
    },
    putPreview: unexpected,
    remove: (ref) => {
      return Effect.sync(() => {
        MutableHashMap.remove(results, recordKey(ref));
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
  const sequence = Ref.makeUnsafe(0);

  return {
    next: Effect.gen(function* () {
      const id = yield* Ref.updateAndGet(sequence, (count) => {
        return count + 1;
      });

      return `id-${id}`;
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
    compositions: createCompositions(MutableHashMap.empty()),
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
    generations: createGenerations(MutableHashMap.empty()),
    generator: createGenerator(bytes, submit),
    ids: createSequentialIds(),
    images: createImages(MutableHashMap.empty()),
    previewRenderer: { inspect: unexpected, render: unexpected },
    results: createResults(MutableHashMap.empty(), bytes),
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

    yield* Effect.forEach(
      ['scene', 'person'] as const,
      (role) => {
        return app.attachImage(draft.id, { file: {}, role });
      },
      { discard: true },
    );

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
