import { Effect, HashSet, Predicate } from 'effect';
import { Url } from 'effect/http';
import type { LoadModule } from 'remix/component';

import { StudioModuleError } from '#src/app/ui/studio-module-error.ts';

/**
 * Imports a script and resolves its module namespace object.
 */
type ImportModule = (url: string) => Promise<object>;

/**
 * Export names of the client components the server may ask the browser to hydrate.
 */
const STUDIO_COMPONENTS = HashSet.make('Connection', 'Group', 'Groups', 'Library', 'Result');

/**
 * Path of the bundled Studio script that exports the hydratable components.
 */
const STUDIO_SCRIPT_PATH = '/assets/studio.js';

/**
 * Resolves a module URL from the page against this origin, failing with a typed error when it is malformed.
 */
const parseModuleUrl = (moduleUrl: string, origin: string) => {
  return Effect.fromResult(Url.fromString(moduleUrl, origin)).pipe(
    Effect.mapError((cause) => {
      return StudioModuleError.make({
        cause,
        message: 'Unknown Studio component',
      });
    }),
  );
};

/**
 * Whether a module request targets a known component of this origin's Studio script.
 */
const isStudioComponent = (url: URL, origin: string, exportName: string) => {
  return url.origin === origin && url.pathname === STUDIO_SCRIPT_PATH && HashSet.has(STUDIO_COMPONENTS, exportName);
};

/**
 * Loads hydrated Studio components, refusing any module other than this origin's Studio script.
 */
export const createStudioModuleLoader = (origin: string, importModule: ImportModule): LoadModule => {
  /**
   * Imports the Studio script and returns the requested component export, rejecting unknown or non-function exports.
   */
  const loadComponent = Effect.fn('StudioModuleLoader.loadComponent')(function* (moduleUrl: string, exportName: string) {
    const url = yield* parseModuleUrl(moduleUrl, origin);

    if (!isStudioComponent(url, origin, exportName)) {
      return yield* StudioModuleError.make({
        message: 'Unknown Studio component',
      });
    }

    const studioModule = yield* Effect.tryPromise({
      catch: (cause) => {
        return StudioModuleError.make({
          cause,
          message: 'Could not load the Studio script',
        });
      },
      try: () => {
        return importModule(url.href);
      },
    });

    if (!Predicate.hasProperty(studioModule, exportName) || !Predicate.isFunction(studioModule[exportName])) {
      return yield* StudioModuleError.make({
        message: 'Invalid Studio component',
      });
    }

    return studioModule[exportName];
  });

  return (moduleUrl, exportName) => {
    return Effect.runPromise(loadComponent(moduleUrl, exportName));
  };
};
