import { describe, it } from '@effect/vitest';
import { Effect, Predicate } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { createStudioModuleLoader } from '@/app/ui/module-loader';

/**
 * Importer the Studio module loader calls with a module URL.
 */
type ImportModule = Parameters<typeof createStudioModuleLoader>[1];

/**
 * Module importer that serves a stale or fresh Gallery export depending on the version query.
 */
const importGalleryVersion = (url: string) => {
  const version = new URL(url).searchParams.get('v');

  return Effect.runPromise(
    Effect.succeed({
      Gallery: () => {
        return version;
      },
    }),
  );
};

/**
 * Loads the Gallery export of a module URL through a Studio module loader, which may answer synchronously or with a Promise.
 */
const loadGallery = (loader: ReturnType<typeof createStudioModuleLoader>, moduleUrl: string) => {
  return Effect.suspend(() => {
    const loaded = loader(moduleUrl, 'Gallery');

    if (Predicate.isPromise(loaded)) {
      return Effect.promise(() => {
        return loaded;
      });
    }

    return Effect.succeed(loaded);
  });
};

describe('Version-aware client module loading', () => {
  it.effect('imports the requested version instead of reusing stale component exports', () => {
    return Effect.gen(function* () {
      const loader = createStudioModuleLoader('https://studio.example', importGalleryVersion);

      const stale = yield* loadGallery(loader, '/assets/studio.js?v=old');

      const fresh = yield* loadGallery(loader, '/assets/studio.js?v=new');

      expect(fresh).not.toBe(stale);
    });
  });

  it.effect('rejects another origin before importing a module', () => {
    return Effect.gen(function* () {
      const importing = vi.fn<ImportModule>();
      const loader = createStudioModuleLoader('https://studio.example', importing);

      const rejection = yield* loadGallery(loader, 'https://evil.example/assets/studio.js?v=new').pipe(
        Effect.catchDefect((defect) => {
          return Effect.succeed(defect);
        }),
      );

      expect(rejection).toBeInstanceOf(Error);
      expect(importing).not.toHaveBeenCalled();
    });
  });
});
