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
 * The Library export of the first build of the Studio script.
 */
const FIRST_BUILD_LIBRARY = () => {
  return 'build-1';
};

/**
 * The Library export of the second build of the Studio script.
 */
const SECOND_BUILD_LIBRARY = () => {
  return 'build-2';
};

/**
 * The Library export of each build of the Studio script, by the version its URL names.
 */
const LIBRARY_BUILDS: Record.ReadonlyRecord<string, () => string> = {
  'build-1': FIRST_BUILD_LIBRARY,
  'build-2': SECOND_BUILD_LIBRARY,
};

/**
 * Module importer that serves the Library export of the build named by the module URL's version query.
 */
const importLibraryBuild = (url: string) => {
  const version = UrlParams.getFirst(Url.urlParams(Result.getOrThrow(Url.fromString(url))), 'v');

  const library = Option.flatMap(version, (name) => {
    return Record.get(LIBRARY_BUILDS, name);
  });

  return Promise.resolve({
    Library: Option.getOrUndefined(library),
  });
};

/**
 * Module importer that serves Library builds and records every URL it is asked to import.
 */
const recordingImporter = () => {
  const imported = MutableRef.make<readonly string[]>([]);

  /**
   * Records the module URL, then serves its Library build.
   */
  const importModule = (url: string) => {
    MutableRef.update(imported, Array.append(url));

    return importLibraryBuild(url);
  };

  return {
    imported,
    importModule,
  };
};

/**
 * Loads the Library export of a module URL through a Studio module loader, which may answer synchronously or with a
 * Promise; a rejected load is a defect.
 */
const loadLibrary = (loader: LoadModule, moduleUrl: string) => {
  return Effect.suspend(() => {
    const loaded = loader(moduleUrl, 'Library');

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
      const loader = createStudioModuleLoader(STUDIO_ORIGIN, importLibraryBuild);

      const first = yield* loadLibrary(loader, '/assets/studio.js?v=build-1');
      const second = yield* loadLibrary(loader, '/assets/studio.js?v=build-2');

      assert.deepStrictEqual([first, second], [FIRST_BUILD_LIBRARY, SECOND_BUILD_LIBRARY]);
    });
  });

  it.effect('rejects another origin before importing a module', () => {
    return Effect.gen(function* () {
      const { imported, importModule } = recordingImporter();
      const loader = createStudioModuleLoader(STUDIO_ORIGIN, importModule);

      const exit = yield* Effect.exit(loadLibrary(loader, 'https://evil.example/assets/studio.js?v=build-1'));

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
