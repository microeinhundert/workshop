import { Cause, Console, Effect } from 'effect';

import { afterFirstPaint, browserFrames } from '#src/app/ui/first-paint.ts';
import { loadHydrationChunk } from '#src/app/ui/hydration-chunk.ts';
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
 * Loads the program that hydrates the page from a chunk of its own once the browser has painted the server's HTML, so
 * compiling the app does not hold the first paint back; a chunk that fails to load reloads the page once and is logged.
 */
const loadHydration = () => {
  return loadHydrationChunk(
    () => {
      return import('#src/app/ui/studio-hydrate.ts');
    },
    () => {
      return sessionStorage;
    },
    () => {
      location.reload();
    },
  );
};

/**
 * The running Effect UI app that hydrates the server-rendered Studio page in `#app` and keeps it running.
 */
const app = Effect.runFork(
  Effect.gen(function* () {
    yield* afterFirstPaint(browserFrames);

    const { hydrateStudio } = yield* loadHydration();

    return yield* hydrateStudio;
  }).pipe(Effect.tapCause(reportFailure)),
);

watchPageLifecycle(app, () => {
  location.reload();
});
