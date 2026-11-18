import { Effect, HashSet, Predicate } from 'effect';
import type { LoadModule } from 'remix/component';

import { StudioModuleError } from '@/app/ui/errors';

type ImportModule = (url: string) => Promise<Record<string, unknown>>;

/**
 * Export names of the client components the server may ask the browser to hydrate.
 */
const STUDIO_COMPONENTS = HashSet.make('Connection', 'Gallery', 'Group');

/**
 * Path of the bundled Studio script that exports the hydratable components.
 */
const STUDIO_SCRIPT_PATH = '/assets/studio.js';

/**
 * Resolves a module URL from the page against this origin, failing with a typed error when it is malformed.
 */
const parseModuleUrl = (moduleUrl: string, origin: string) => {
  return Effect.try({
    catch: (cause) => {
      return new StudioModuleError('Unknown Studio component', { cause });
    },
    try: () => {
      return new URL(moduleUrl, origin);
    },
  });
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
  const loadComponent = Effect.fn('StudioModuleLoader.load')(function* (moduleUrl: string, exportName: string) {
    const url = yield* parseModuleUrl(moduleUrl, origin);

    if (!isStudioComponent(url, origin, exportName)) {
      return yield* new StudioModuleError('Unknown Studio component');
    }

    const studioModule = yield* Effect.tryPromise({
      catch: (cause) => {
        return new StudioModuleError('Could not load the Studio script', { cause });
      },
      try: async () => {
        return await importModule(url.href);
      },
    });

    const component = studioModule[exportName];

    if (!Predicate.isFunction(component)) {
      return yield* new StudioModuleError('Invalid Studio component');
    }

    return component;
  });

  return async (moduleUrl, exportName) => {
    return await Effect.runPromise(loadComponent(moduleUrl, exportName));
  };
};
