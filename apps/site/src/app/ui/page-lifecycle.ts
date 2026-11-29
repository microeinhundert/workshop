import { Effect, Fiber } from 'effect';

/**
 * Ties the running app to the page's lifecycle: leaving the page interrupts the app's fiber, which releases the
 * hydrated root and everything its scope holds, and a page the back-forward cache restores, whose app was stopped as
 * it was left, reloads so a fresh app hydrates it.
 */
export const watchPageLifecycle = (app: Fiber.Fiber<unknown, unknown>, reload: () => void) => {
  window.addEventListener('pagehide', () => {
    app.pipe(Fiber.interrupt, Effect.runFork);
  });

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      reload();
    }
  });
};
