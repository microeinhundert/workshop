import { Effect, HashSet, Predicate } from 'effect';
import type { LoadModule } from 'remix/component';

import { StudioModuleError } from '@/app/ui/errors';

type ImportModule = (url: string) => Promise<Record<string, unknown>>;

const STUDIO_COMPONENTS = HashSet.make('Connection', 'Gallery', 'Group');

const STUDIO_SCRIPT_PATH = '/assets/studio.js';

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

const isStudioComponent = (url: URL, origin: string, exportName: string) => {
  return url.origin === origin && url.pathname === STUDIO_SCRIPT_PATH && HashSet.has(STUDIO_COMPONENTS, exportName);
};

/** Loads hydrated Studio components, refusing any module other than this origin's Studio script. */
export const createStudioModuleLoader = (origin: string, importModule: ImportModule): LoadModule => {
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
