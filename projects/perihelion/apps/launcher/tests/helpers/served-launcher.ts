import { PROCESS_GRACE, streamProcessLines } from '@microeinhundert/effect-kit';
import { scopedBrowser, scopedContext } from '@microeinhundert/test-kit/browsers';
import { Array, Deferred, Effect, Function, MutableRef, pipe, Stream, String } from 'effect';
import { ChildProcess } from 'effect/process';
import type { ConsoleMessage, Page } from 'playwright';

import { tellRefusals } from '#tests/helpers/in-served-page.ts';
import { buildLauncher } from '#tests/helpers/opened-launcher.ts';

/**
 * The folder of the Launcher that answers a browser in place of its own window.
 */
const SERVED = 'tests/served';

/**
 * A person whose Mac speaks a language that is read from the right and has digits of its own, which the page, in
 * English throughout, must not follow.
 */
const READER = {
  locale: 'ar-EG',
  viewport: {
    height: 720,
    width: 1152,
  },
};

/**
 * What a line of the page's console begins with where the policy refused something.
 */
const REFUSAL_MARK = 'refused by the policy: ';

/**
 * Whether a line of the page's console tells of something the policy refused.
 */
export const isRefusal = (message: ConsoleMessage): boolean => {
  return String.startsWith(message.text(), REFUSAL_MARK);
};

/**
 * Variables of the environment the Launcher is started in.
 */
type Variables = { readonly [Name in string]: string };

/**
 * Starts the build with these variables for the scope: gives the address it answers at.
 */
const servedAt = Effect.fnUntraced(function* (build: string, env: Variables) {
  const address = yield* Deferred.make<string>();

  const command = ChildProcess.make('node', [`${build}/server/index.js`], {
    env,
    extendEnv: true,
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  yield* streamProcessLines(command, Function.constant(Effect.void)).pipe(
    Stream.filter(String.startsWith('http://')),
    Stream.runForEach((line) => {
      return Deferred.succeed(address, line);
    }),
    Effect.forkScoped,
  );

  return yield* Deferred.await(address);
});

/**
 * Writes down everything the policy of the page refuses, once {@link tellRefusals} runs in it: gives what that was so
 * far.
 */
const refusalsOf = (page: Page) => {
  const refusals = MutableRef.make(Array.empty<string>());

  page.on('console', (message) => {
    if (isRefusal(message)) {
      MutableRef.update(refusals, Array.append(pipe(message.text(), String.slice(REFUSAL_MARK.length))));
    }
  });

  return Effect.sync(() => {
    return MutableRef.get(refusals);
  });
};

/**
 * Counts how often the page asks the Stage to go somewhere: gives how often it did since that was last read.
 */
const requestsOf = (page: Page) => {
  const count = MutableRef.make(0);

  page.on('request', (request) => {
    if (pipe(request.url(), String.includes('/show/transport'))) {
      MutableRef.increment(count);
    }
  });

  return Effect.sync(() => {
    return MutableRef.getAndSet(count, 0);
  });
};

/**
 * Builds the Launcher with stand-ins, starts it with these variables, and opens its page in a browser of the scope,
 * under the policy the Launcher sends with it. It needs no Electron, so it shows the page where no window can open,
 * too.
 */
export const servedLauncher = Effect.fnUntraced(function* (env: Variables) {
  const build = yield* buildLauncher(SERVED);
  const address = yield* servedAt(build, env);
  const browser = yield* scopedBrowser;
  const context = yield* scopedContext(browser, READER);

  const page = yield* Effect.promise(() => {
    return context.newPage();
  });

  const refused = refusalsOf(page);
  const asked = requestsOf(page);

  yield* Effect.promise(() => {
    return page.addInitScript(tellRefusals, REFUSAL_MARK);
  });
  yield* Effect.promise(() => {
    return page.goto(address);
  });

  return {
    address,
    asked,
    page,
    refused,
  };
});
