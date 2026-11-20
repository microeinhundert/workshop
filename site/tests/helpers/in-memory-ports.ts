import { Array, Effect, Function, MutableHashMap, Option, Redacted } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { scriptedOperation } from '#tests/helpers/scripted-operation.ts';
import type { Composition } from '@/features/drafts/model/composition';
import type { CompositionRepository } from '@/features/drafts/model/composition-repository';
import type { ImageStore } from '@/features/drafts/model/image-store';
import { R2Generations } from '@/features/generations/api/r2-generations';
import type { ImageGenerator } from '@/features/generations/model/image-generator';
import { AcceptedSubmissionSchema, ProviderObservationSchema } from '@/features/generations/model/provider-outcome';
import { R2Results } from '@/features/results/api/r2-results';
import type { PreviewRenderer } from '@/features/results/model/preview-renderer';
import { UserStorage } from '@/shared/api/r2-user-storage';
import type { ImageBytes } from '@/shared/model/images';
import type { StoredAsset } from '@/shared/model/stored-asset';

/**
 * MIME type of every fixture image.
 */
const PNG_MIME = 'image/png';

/**
 * Number of original bytes the fixture renderer copies into a preview.
 */
const PREVIEW_BYTES = 16;

/**
 * Port operation a use case must not reach in these tests.
 */
const unexpected = () => {
  return Effect.die('Unexpected test port operation');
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
  return Effect.succeed(AcceptedSubmissionSchema.make({ bflId: 'test-job', pollingUrl: 'test-poll' }));
};

/**
 * Reports a provider job as ready with a result to download.
 */
const readyObservation: ImageGenerator['poll'] = () => {
  return Effect.succeed(ProviderObservationSchema.make({ result: Option.some({ sample: 'test-result' }), status: 'Ready' }));
};

/**
 * Scripted provider operations: by default a submission is accepted as a pending job, a status check reports it ready
 * and a download delivers the given bytes.
 */
const createGenerator = (bytes: Uint8Array) => {
  /**
   * Delivers the fixture's result image.
   */
  const delivery: ImageGenerator['download'] = () => {
    return Effect.succeed({ data: bytes, mime: PNG_MIME });
  };

  return { download: scriptedOperation(delivery), poll: scriptedOperation(readyObservation), submit: scriptedOperation(pendingSubmission) };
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
 * Reports fixed dimensions for every inspected image.
 */
const fixedDimensions: PreviewRenderer['inspect'] = () => {
  return Effect.succeed({ height: 3, width: 4 });
};

/**
 * Renders a preview as the first bytes of the original, read through its ranged source.
 */
const leadingBytes: PreviewRenderer['render'] = (source) => {
  return Effect.map(source.read(0, PREVIEW_BYTES), (data) => {
    return { data, mime: 'image/jpeg' };
  });
};

/**
 * Scripted preview renderer operations: by default inspection reports fixed dimensions and a rendered preview is the
 * first bytes of the original.
 */
const createPreviewRenderer = () => {
  return { inspect: scriptedOperation(fixedDimensions), render: scriptedOperation(leadingBytes) };
};

/**
 * In-memory ports around a scripted provider and preview renderer, whose operations a test scripts and reads back
 * through `#tests/helpers/scripted-operation.ts`; time follows Effect's Clock, so `it.effect` drives it with
 * `TestClock`. Generations and results use the R2 adapters over one `MemoryBucket`, so their claim, tombstone, listing
 * and range rules are the production ones.
 */
export const createPorts = (bytes: Uint8Array) => {
  const bucket = new MemoryBucket();
  const storage = new UserStorage(bucket, 'alice');

  return {
    bucket,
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
    generations: new R2Generations(storage),
    generator: createGenerator(bytes),
    images: createImages(MutableHashMap.empty()),
    keyVerifier: { verify: Function.constant(Effect.void) },
    previewRenderer: createPreviewRenderer(),
    random: SecureRandom.make(SecureRandom.randomBytesUnsafe),
    results: new R2Results(storage),
  };
};

/**
 * The fixture ports.
 */
export type Ports = ReturnType<typeof createPorts>;
