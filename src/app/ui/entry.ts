import { Console, Effect, Predicate } from 'effect';
import { run } from 'remix/component';

import { createStudioModuleLoader } from '@/app/ui/module-loader';

/**
 * Logged when a hydrated component fails to update, so the console tells the user how to recover.
 */
const UPDATE_FAILURE_MESSAGE = 'Studio could not update the page. Please reload to try again.';

/**
 * Dynamically imports a Studio script and narrows its namespace to a record of exports,
 * treating anything that is not an object as a module without exports.
 */
const importStudioModule = async (url: string): Promise<Record<string, unknown>> => {
  const studioModule: unknown = await import(url);

  if (!Predicate.isObject(studioModule)) {
    return {};
  }

  return studioModule;
};

/**
 * The running Remix client that hydrates the server-rendered Studio components on this page.
 */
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
