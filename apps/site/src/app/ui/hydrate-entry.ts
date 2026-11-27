import { Cause, Console, Effect, Fiber } from 'effect';

import { hydrateStudio } from '#src/app/ui/studio-hydrate.ts';

/**
 * Logged when the page could not be hydrated or stopped running, so the console tells the user how to recover.
 */
const UPDATE_FAILURE_MESSAGE = 'Studio could not update the page. Please reload to try again.';

/**
 * Logs the failure message for every way the app can end except being stopped as the page is left.
 */
const reportFailure = (cause: Cause.Cause<unknown>) => {
  if (Cause.hasInterruptsOnly(cause)) {
    return Effect.void;
  }

  return Console.error(UPDATE_FAILURE_MESSAGE);
};

/**
 * The running Effect UI app that hydrates the server-rendered Studio page in `#app` and keeps it running.
 */
const app = Effect.runFork(hydrateStudio.pipe(Effect.tapCause(reportFailure)));

window.addEventListener('pagehide', () => {
  Effect.runFork(Fiber.interrupt(app));
});

window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    location.reload();
  }
});
