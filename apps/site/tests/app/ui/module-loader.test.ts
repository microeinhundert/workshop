import { assert, describe, it } from '@effect/vitest';
import { assertExitFailure } from '@effect/vitest/utils';
import { Array, Cause, Effect, MutableRef, Option, Predicate, Record, Result } from 'effect';
import { Url, UrlParams } from 'effect/http';
import type { LoadModule } from 'remix/component';

import { createStudioModuleLoader } from '#src/app/ui/module-loader.ts';
import { StudioModuleError } from '#src/app/ui/studio-module-error.ts';

/**
 * Origin the Studio module loader serves.
 */
const STUDIO_ORIGIN = 'https://studio.example';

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
const GALLERY_BUILDS: Record.ReadonlyRecord<string, () => string> = {
  'build-1': FIRST_BUILD_GALLERY,
  'build-2': SECOND_BUILD_GALLERY,
};

/**
 * Module importer that serves the Gallery export of the build named by the module URL's version query.
 */
const importGalleryBuild = (url: string) => {
  const version = UrlParams.getFirst(Url.urlParams(Result.getOrThrow(Url.fromString(url))), 'v');

  const gallery = Option.flatMap(version, (name) => {
    return Record.get(GALLERY_BUILDS, name);
  });

  return Promise.resolve({
    Gallery: Option.getOrUndefined(gallery),
  });
};

/**
 * Module importer that serves Gallery builds and records every URL it is asked to import.
 */
const recordingImporter = () => {
  const imported = MutableRef.make<readonly string[]>([]);

  /**
   * Records the module URL, then serves its Gallery build.
   */
  const importModule = (url: string) => {
    MutableRef.update(imported, Array.append(url));

    return importGalleryBuild(url);
  };

  return {
    imported,
    importModule,
  };
};

/**
 * Loads the Gallery export of a module URL through a Studio module loader, which may answer synchronously or with a
 * Promise; a rejected load is a defect.
 */
const loadGallery = (loader: LoadModule, moduleUrl: string) => {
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
      const loader = createStudioModuleLoader(STUDIO_ORIGIN, importGalleryBuild);

      const first = yield* loadGallery(loader, '/assets/studio.js?v=build-1');
      const second = yield* loadGallery(loader, '/assets/studio.js?v=build-2');

      assert.deepStrictEqual([first, second], [FIRST_BUILD_GALLERY, SECOND_BUILD_GALLERY]);
    });
  });

  it.effect('rejects another origin before importing a module', () => {
    return Effect.gen(function* () {
      const { imported, importModule } = recordingImporter();
      const loader = createStudioModuleLoader(STUDIO_ORIGIN, importModule);

      const exit = yield* Effect.exit(loadGallery(loader, 'https://evil.example/assets/studio.js?v=build-1'));

      assertExitFailure(
        exit,
        Cause.die(
          StudioModuleError.make({
            message: 'Unknown Studio component',
          }),
        ),
      );
      assert.lengthOf(MutableRef.get(imported), 0);
    });
  });
});
