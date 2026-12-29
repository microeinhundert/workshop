import { defineBrowserCommand } from '@vitest/browser-playwright';
import { Cause, Duration, Effect, Fiber, Function, MutableHashMap, Option, Predicate } from 'effect';
import type { Frame } from 'playwright';
import type { BrowserCommandContext } from 'vitest/node';

/**
 * The longest a page may take for one story, from before it is drawn until it has been looked into.
 * Vitest gives the test 15 seconds and each of the two looks after it 30, and says more when one
 * runs out, so this is longer than all of them: it is for a page that can no longer keep a limit.
 */
const LONGEST_STEP = Duration.minutes(2);

/**
 * The longest a page takes to close.
 */
const LONGEST_CLOSE = Duration.seconds(10);

/**
 * What waits for each page that runs stories to say what it does next, by the session of the page.
 */
const watches = MutableHashMap.empty<string, Fiber.Fiber<void>>();

/**
 * Closes a page from which nothing more is heard after it began a step,
 * and says which one it was. Vitest fails the run once the page is gone.
 */
const closeWhenStuck = Effect.fn('closeWhenStuck')(function* ({ page, project, testPath }: Pick<BrowserCommandContext, 'page' | 'project' | 'testPath'>, stories: Frame, step: string) {
  const { logger } = project.vitest;

  yield* Effect.sleep(LONGEST_STEP);

  // The page of a file is gone once the file is done, also where none of its stories ran.
  if (stories.isDetached()) {
    return;
  }

  logger.error(`The page of the stories is stuck: ${Duration.format(LONGEST_STEP)} ago it began ${step} of ${testPath}, and has said nothing since.`);

  yield* Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      return page.close();
    },
  }).pipe(
    Effect.catch(Effect.failCause),
    Effect.timeout(LONGEST_CLOSE),
    Effect.tapCause((cause) => {
      // The page has said something after all, so nobody waits for its end any more.
      if (Cause.hasInterruptsOnly(cause)) {
        return Effect.void;
      }

      return Effect.sync(() => {
        logger.error(`The stuck page could not be closed, so the run has to be ended by hand: ${Cause.pretty(cause)}`);
      });
    }),
  );
});

/**
 * Hears from the page of the tests what it is about to do, `null` when it is done, and watches
 * it from there. A page stuck in a script keeps no limit of its own, and Vitest's heartbeat is
 * answered by the browser and not by the page, so without this the run would wait for good.
 */
export const watchPage = defineBrowserCommand((context, step: null | string) => {
  const { sessionId } = context;

  return Effect.gen(function* () {
    yield* Option.match(MutableHashMap.get(watches, sessionId), {
      onNone: Function.constant(Effect.void),
      onSome: Fiber.interrupt,
    });

    MutableHashMap.remove(watches, sessionId);

    if (Predicate.isNotNull(step)) {
      const stories = yield* Effect.tryPromise({
        catch: Cause.die,
        try: () => {
          return context.frame();
        },
      }).pipe(Effect.catch(Effect.failCause));

      const watch = yield* Effect.forkDetach(closeWhenStuck(context, stories, step));

      MutableHashMap.set(watches, sessionId, watch);
    }
  }).pipe(Effect.runPromise);
});
