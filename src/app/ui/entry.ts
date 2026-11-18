import { Console, Effect, Predicate } from 'effect';
import { run } from 'remix/component';

import { createStudioModuleLoader } from '@/app/ui/module-loader';

const UPDATE_FAILURE_MESSAGE = 'Studio could not update the page. Please reload to try again.';

const importStudioModule = async (url: string): Promise<Record<string, unknown>> => {
  const studioModule: unknown = await import(url);
  if (!Predicate.isObject(studioModule)) {
    return {};
  }
  return studioModule;
};

const app = run({ loadModule: createStudioModuleLoader(location.origin, importStudioModule) });

app.addEventListener('error', () => {
  Effect.runSync(Console.error(UPDATE_FAILURE_MESSAGE));
});

window.addEventListener('pagehide', () => {
  app.dispose();
});

window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    location.reload();
  }
});
