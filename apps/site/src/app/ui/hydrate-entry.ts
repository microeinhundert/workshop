import { Cause, Console, Effect } from 'effect';

import { watchPageLifecycle } from '#src/app/ui/page-lifecycle.ts';

/**
 * Logged when the page could not be hydrated or stopped running, so the console tells the user how to recover.
 */
const UPDATE_FAILURE_MESSAGE = 'Studio could not update the page. Please reload to try again.';

/**
 * Logs the failure message with its cause for every way the app can end except being stopped as the page is left.
 */
const reportFailure = (cause: Cause.Cause<unknown>) => {
  if (Cause.hasInterruptsOnly(cause)) {
    return Effect.void;
  }

  return Console.error(UPDATE_FAILURE_MESSAGE, Cause.pretty(cause));
};

/**
 * Loads the program that hydrates the page from a chunk of its own, so the browser parses and paints the server's HTML
 * before it compiles the app; a chunk that fails to load is a defect the entry logs.
 */
const loadHydration = () => {
  return Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      return import('#src/app/ui/studio-hydrate.ts');
    },
  }).pipe(Effect.catch(Effect.failCause));
};

/**
 * The running Effect UI app that hydrates the server-rendered Studio page in `#app` and keeps it running.
 */
const app = Effect.runFork(
  loadHydration().pipe(
    Effect.flatMap(({ hydrateStudio }) => {
      return hydrateStudio;
    }),
    Effect.tapCause(reportFailure),
  ),
);

watchPageLifecycle(app, () => {
  location.reload();
});
