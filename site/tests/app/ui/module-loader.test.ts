import { describe, it } from '@effect/vitest';
import { Effect, Option, Predicate, Record } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { createStudioModuleLoader } from '@/app/ui/module-loader';

/**
 * Importer the Studio module loader calls with a module URL.
 */
type ImportModule = Parameters<typeof createStudioModuleLoader>[1];

/**
 * The Gallery export of the first build of the Studio script.
 */
const FIRST_BUILD_GALLERY = () => {
  return 'build-1';
};

/**
 * The Gallery export of the second build of the Studio script.
 */
const SECOND_BUILD_GALLERY = () => {
  return 'build-2';
};

/**
 * The Gallery export of each build of the Studio script, by the version its URL names.
 */
const GALLERY_BUILDS: Record.ReadonlyRecord<string, () => string> = { 'build-1': FIRST_BUILD_GALLERY, 'build-2': SECOND_BUILD_GALLERY };

/**
 * Module importer that serves the Gallery export of the build named by the module URL's version query.
 */
const importGalleryBuild = (url: string) => {
  const version = Option.fromNullOr(new URL(url).searchParams.get('v'));

  const gallery = Option.flatMap(version, (name) => {
    return Record.get(GALLERY_BUILDS, name);
  });

  return Effect.runPromise(Effect.succeed({ Gallery: Option.getOrUndefined(gallery) }));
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
  it.effect('loads the component export of each requested script version', () => {
    return Effect.gen(function* () {
      const loader = createStudioModuleLoader('https://studio.example', importGalleryBuild);
      const first = yield* loadGallery(loader, '/assets/studio.js?v=build-1');
      const second = yield* loadGallery(loader, '/assets/studio.js?v=build-2');
      expect([first, second]).toStrictEqual([FIRST_BUILD_GALLERY, SECOND_BUILD_GALLERY]);
    });
  });

  it.effect('rejects another origin before importing a module', () => {
    return Effect.gen(function* () {
      const importing = vi.fn<ImportModule>();
      const loader = createStudioModuleLoader('https://studio.example', importing);

      const rejection = yield* loadGallery(loader, 'https://evil.example/assets/studio.js?v=build-1').pipe(
        Effect.catchDefect((defect) => {
          return Effect.succeed(defect);
        }),
      );

      expect(rejection).toBeInstanceOf(Error);
      expect(importing).not.toHaveBeenCalled();
    });
  });
});
