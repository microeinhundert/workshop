import { Array, Context, Effect, Layer, MutableHashMap, Option, Redacted, Result } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { vi } from 'vite-plus/test';

import { RpcCaller } from '@/app/rpc/rpc-handlers';
import { studioLayer } from '@/app/studio-layer';
import { CompositionService, UserData } from '@/app/studio-service';
import type { Composition } from '@/features/drafts/model/composition';
import { type CompositionRepository, Compositions } from '@/features/drafts/model/ports';
import type { GenerationRecord } from '@/features/generations/model/generation-record';
import { type GenerationRepository, Generations } from '@/features/generations/model/ports';
import { PreviewImages } from '@/features/results/model/ports';
import { domainEventBus } from '@/shared/lib/domain-event-bus';
import { type GenerationRef, IdentifierSchema } from '@/shared/model/identity';
import { Attachments, Credentials, Generator, type ImageGenerator, Images, type ImageStore, Results, type ResultStore, type StoredAsset } from '@/shared/model/ports';
import type { ImageBytes } from '@/shared/model/schemas';

import { generationRef, ORIGIN } from './addresses.ts';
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
 * View of the value stored under a key, or null when nothing is stored there.
 */
const lookup = <Key, Value, View>(map: MutableHashMap.MutableHashMap<Key, Value>, key: Key, view: (value: Value) => View) => {
  return Option.getOrNull(Option.map(MutableHashMap.get(map, key), view));
};

/**
 * A stored value as it is; domain values are immutable, so no copy is needed.
 */
const storedValue = <Value>(value: Value) => {
  return value;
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
    verify: () => {
      return Effect.void;
    },
  };
};

/**
 * In-memory draft repository.
 */
const createCompositions = (drafts: MutableHashMap.MutableHashMap<string, Composition>): CompositionRepository => {
  return {
    get: (id) => {
      return Effect.sync(() => {
        return lookup(drafts, id, storedValue);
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
        return lookup(jobs, recordKey(ref), storedValue);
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
const createImages = (images: MutableHashMap.MutableHashMap<string, ImageBytes>): ImageStore => {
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
const createHead = (results: MutableHashMap.MutableHashMap<string, ImageBytes>, bytes: Uint8Array): ResultStore['head'] => {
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
const createResults = (results: MutableHashMap.MutableHashMap<string, ImageBytes>, bytes: Uint8Array): ResultStore => {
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
 * In-memory ports around a spy-able provider; time follows Effect's Clock, so `it.effect` drives it with `TestClock`.
 */
const createPorts = (bytes: Uint8Array) => {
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
        return Effect.succeed(Redacted.make('test-key'));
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
type Ports = ReturnType<typeof createPorts>;

/**
 * The fixture user's repositories, as the request context of the Worker would provide them.
 */
const userContext = (ports: Ports) => {
  return Context.make(Compositions, ports.compositions).pipe(
    Context.add(Generations, ports.generations),
    Context.add(Images, ports.images),
    Context.add(Results, ports.results),
    Context.add(Credentials, ports.credentials),
  );
};

/**
 * The request services of the fixture user: their repositories, opened for whichever user a request names, and the
 * RPC caller the Worker derives from the signed-in request.
 */
const requestLayer = (ports: Ports) => {
  return Layer.mergeAll(
    Layer.succeedContext(userContext(ports)),
    Layer.succeed(UserData, {
      open: () => {
        return Effect.succeed(userContext(ports));
      },
    }),
    Layer.succeed(RpcCaller, { origin: ORIGIN, userId: IdentifierSchema.make('alice') }),
  );
};

/**
 * The Studio layer on the fixture's global adapters, with the domain event bus a test may subscribe to.
 */
const fixtureLayer = (ports: Ports) => {
  return studioLayer.pipe(
    Layer.provide(
      Layer.mergeAll(Layer.succeed(Generator, ports.generator), Layer.succeed(Attachments, ports.chatImages), Layer.succeed(PreviewImages, ports.previewRenderer), Layer.succeed(SecureRandom.SecureRandom, ports.random)),
    ),
    Layer.provideMerge(domainEventBus),
  );
};

/**
 * What a test inspects and steers besides the facade: the result bytes the provider delivers, the provider spies
 * and the in-memory ports.
 */
export class ApplicationFixture extends Context.Service<ApplicationFixture, { readonly bytes: Uint8Array; readonly generator: Ports['generator']; readonly ports: Ports }>()(
  'flux-person-compose-studio/tests/helpers/application/ApplicationFixture',
) {}

/**
 * Application-level fixture: the composition use cases wired to fresh in-memory ports, with the fixture user's
 * repositories and RPC caller provided as the Worker provides them per request. Suites build it per test with
 * `layer(applicationLayer, { buildPerTest: true })`; a test steers the provider through `generator.submit`.
 */
export const applicationLayer = Layer.unwrap(
  Effect.sync(() => {
    const bytes = png();
    const ports = createPorts(bytes);

    return Layer.mergeAll(fixtureLayer(ports), requestLayer(ports), Layer.succeed(ApplicationFixture, { bytes, generator: ports.generator, ports }));
  }),
);

/**
 * Creates a draft with both references and a layout, ready to generate.
 */
export const prepared = Effect.gen(function* () {
  const app = yield* CompositionService;
  const draft = yield* app.create();

  yield* Effect.forEach(
    ['scene', 'person'] as const,
    (role) => {
      return app.attachImage(draft.id, { file: {}, role });
    },
    { concurrency: 1, discard: true },
  );

  yield* app.update(draft.id, { boxes: layout(), prompt: CAPTION });

  return { app, draft, ref: generationRef(draft.id, 'request-1') };
});

/**
 * Prepares a draft and polls its first generation to a stored result.
 */
export const completed = Effect.gen(function* () {
  const setup = yield* prepared;
  yield* setup.app.generate(setup.ref);
  yield* setup.app.poll(setup.ref);

  return setup;
});
