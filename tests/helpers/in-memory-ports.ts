import { Array, Effect, Function, MutableHashMap, Option, Redacted, Result } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { vi } from 'vite-plus/test';

import type { Composition } from '@/features/drafts/model/composition';
import type { CompositionRepository } from '@/features/drafts/model/ports';
import type { GenerationRecord } from '@/features/generations/model/generation-record';
import type { GenerationRepository } from '@/features/generations/model/ports';
import type { GenerationRef } from '@/shared/model/identity';
import type { ImageGenerator, ImageStore, ResultStore, StoredAsset } from '@/shared/model/ports';
import type { ImageBytes } from '@/shared/model/schemas';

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
 * Stored asset view of in-memory image bytes.
 */
const storedAsset = (image: ImageBytes): StoredAsset => {
  return {
    body: image.data,
    mime: image.mime,
    readBytes: Effect.succeed(image.data),
    size: image.data.length,
  };
};

/**
 * Accepts a submission with a pending provider job.
 */
const pendingSubmission: ImageGenerator['submit'] = () => {
  return Effect.succeed({ bfl_id: 'test-job', cost: null, polling_url: 'test-poll', status: 'Pending' as const });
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
      return Effect.succeed({ result: { sample: 'test-result' }, status: 'Ready' as const });
    }),
    submit: vi.fn<ImageGenerator['submit']>(submit),
    verify: Function.constant(Effect.void),
  };
};

/**
 * In-memory draft repository.
 */
const createCompositions = (drafts: MutableHashMap.MutableHashMap<string, Composition>): CompositionRepository => {
  return {
    get: (id) => {
      return Effect.sync(() => {
        return MutableHashMap.get(drafts, id);
      });
    },
    list: Effect.sync(() => {
      return Array.fromIterable(MutableHashMap.values(drafts));
    }),
    markSubmitted: (id, requestId, now) => {
      return Effect.sync(() => {
        MutableHashMap.modify(drafts, id, (draft) => {
          return draft.markSubmitted(requestId, now);
        });
      });
    },
    save: (draft) => {
      return Effect.sync(() => {
        MutableHashMap.set(drafts, draft.id, draft);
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

    return Result.succeed(job);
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
const createClaim = (jobs: MutableHashMap.MutableHashMap<string, GenerationRecord>): GenerationRepository['claim'] => {
  return (job) => {
    return Effect.sync(() => {
      if (MutableHashMap.has(jobs, recordKey(job.ref))) {
        return false;
      }

      MutableHashMap.set(jobs, recordKey(job.ref), job);

      return true;
    });
  };
};

/**
 * Stores a generation unless that would revive a deleted one.
 */
const createSave = (jobs: MutableHashMap.MutableHashMap<string, GenerationRecord>): GenerationRepository['save'] => {
  return (job) => {
    return Effect.sync(() => {
      const isStoredDeleted = Option.exists(MutableHashMap.get(jobs, recordKey(job.ref)), (stored) => {
        return stored.isDeleted;
      });

      if (isStoredDeleted && !job.isDeleted) {
        return false;
      }

      MutableHashMap.set(jobs, recordKey(job.ref), job);

      return true;
    });
  };
};

/**
 * In-memory generation repository with claim-once and tombstone semantics.
 */
const createGenerations = (jobs: MutableHashMap.MutableHashMap<string, GenerationRecord>): GenerationRepository => {
  return {
    claim: createClaim(jobs),
    get: (ref) => {
      return Effect.sync(() => {
        return MutableHashMap.get(jobs, recordKey(ref));
      });
    },
    list: (draftId) => {
      return visiblePage(jobs, (job) => {
        return job.ref.draftId === draftId;
      });
    },
    listAll: () => {
      return visiblePage(jobs, Function.constTrue);
    },
    save: createSave(jobs),
  };
};

/**
 * In-memory reference image store.
 */
const createImages = (images: MutableHashMap.MutableHashMap<string, ImageBytes>): ImageStore => {
  return {
    get: (id) => {
      return Effect.sync(() => {
        return Option.map(MutableHashMap.get(images, id), storedAsset);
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
const createHead = (results: MutableHashMap.MutableHashMap<string, ImageBytes>, bytes: Uint8Array): ResultStore['head'] => {
  return (ref) => {
    return Effect.sync(() => {
      return Option.map(MutableHashMap.get(results, recordKey(ref)), () => {
        return { mime: PNG_MIME, size: bytes.length };
      });
    });
  };
};

/**
 * In-memory result store; preview operations are out of scope for use case tests.
 */
const createResults = (results: MutableHashMap.MutableHashMap<string, ImageBytes>, bytes: Uint8Array): ResultStore => {
  return {
    get: (ref) => {
      return Effect.sync(() => {
        return Option.map(MutableHashMap.get(results, recordKey(ref)), storedAsset);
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
 * In-memory ports around a spy-able provider; time follows Effect's Clock, so `it.effect` drives it with `TestClock`.
 */
export const createPorts = (bytes: Uint8Array) => {
  return {
    chatImages: {
      download: () => {
        return Effect.succeed({ data: bytes, mime: PNG_MIME });
      },
    },
    compositions: createCompositions(MutableHashMap.empty()),
    credentials: {
      configured: Effect.succeed(true),
      /**
       * The connected test key; an accessor, so a test can spy on it.
       */
      get get() {
        return Effect.succeedSome(Redacted.make('test-key'));
      },
      remove: unexpected(),
      save: unexpected,
    },
    generations: createGenerations(MutableHashMap.empty()),
    generator: createGenerator(bytes, pendingSubmission),
    images: createImages(MutableHashMap.empty()),
    previewRenderer: { inspect: unexpected, render: unexpected },
    random: SecureRandom.make(SecureRandom.randomBytesUnsafe),
    results: createResults(MutableHashMap.empty(), bytes),
  };
};

/**
 * The fixture ports.
 */
export type Ports = ReturnType<typeof createPorts>;
