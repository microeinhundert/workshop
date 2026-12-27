import { defineBrowserCommand } from '@vitest/browser-playwright';
import { Cause, Duration, Effect, Fiber, Function, MutableHashMap, Option, Predicate } from 'effect';
import type { BrowserCommandContext } from 'vitest/node';

/**
 * The longest a page may take for one story, from before it is drawn until it has been looked into. The limits Vitest
 * has for a test and its hooks are shorter and come first, wherever the page can still keep one.
 */
const LONGEST_STEP = Duration.minutes(1);

/**
 * What waits for each page that runs stories to say what it does next, by the session of the page.
 */
const watches = MutableHashMap.empty<string, Fiber.Fiber<void>>();

/**
 * Closes a page from which nothing more is heard after it began a step, and says which one it was. Vitest fails the run
 * once the page is gone.
 */
const closeWhenStuck = Effect.fn('closeWhenStuck')(function* ({ page, project, testPath }: Pick<BrowserCommandContext, 'page' | 'project' | 'testPath'>, step: string) {
  yield* Effect.sleep(LONGEST_STEP);

  project.vitest.logger.error(`The page of the stories is stuck: ${Duration.format(LONGEST_STEP)} ago it began ${step} of ${testPath}, and has said nothing since.`);

  yield* Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      return page.close();
    },
  }).pipe(Effect.catch(Effect.failCause));
});

/**
 * Hears from the page of the tests what it is about to do, `null` when it is done, and watches it from there. A page
 * stuck in a script keeps no limit of its own, and Vitest's heartbeat is answered by the browser and not by the page,
 * so without this the run would wait for good.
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
      const watch = yield* Effect.forkDetach(closeWhenStuck(context, step));

      MutableHashMap.set(watches, sessionId, watch);
    }
  }).pipe(Effect.runPromise);
});
