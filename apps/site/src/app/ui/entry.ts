import { pageRegistry } from '@studio/ui/lib/page-registry.ts';
import { Console, Effect } from 'effect';
import { run } from 'remix/component';

import { createStudioModuleLoader } from '#src/app/ui/module-loader.ts';
import { resolveStudioFrame } from '#src/app/ui/page-transitions.ts';

/**
 * Logged when a hydrated component fails to update, so the console tells the user how to recover.
 */
const UPDATE_FAILURE_MESSAGE = 'Studio could not update the page. Please reload to try again.';

/**
 * Dynamically imports a Studio script; the module loader checks the requested export before using it.
 */
const importStudioModule = (url: string) => {
  return import(url);
};

/**
 * The running Remix client that hydrates the server-rendered Studio components on this page and moves between pages
 * in place, with a view transition.
 */
const app = run({
  loadModule: createStudioModuleLoader(location.origin, importStudioModule),
  resolveFrame: resolveStudioFrame,
});

app.addEventListener('error', () => {
  Effect.runSync(Console.error(UPDATE_FAILURE_MESSAGE));
});

window.addEventListener('pagehide', () => {
  app.dispose();
  pageRegistry.dispose();
});

window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    location.reload();
  }
});
