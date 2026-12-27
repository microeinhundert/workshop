import { assert } from '@effect/vitest';
import { runProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Effect, Function, String } from 'effect';
import { ChildProcess } from 'effect/process';
import { _electron, type ElectronApplication, type Page } from 'playwright';

import { electronPath } from '#tests/helpers/electron.ts';
import { quitInElectron } from '#tests/helpers/in-electron.ts';

/**
 * The Launcher's folder, two above this one.
 */
const LAUNCHER_FOLDER = `${import.meta.dirname}/../..`;

/**
 * Builds the Launcher whose main module is in the folder, as React Router's command does it for the real one.
 */
export const buildLauncher = Effect.fnUntraced(function* (folder: string) {
  const { exitCode, stderr, stdout } = yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'react-router', 'build', folder], {
      cwd: LAUNCHER_FOLDER,
      forceKillAfter: WRITE_GRACE,
      stdin: 'ignore',
    }),
  );

  assert.strictEqual(exitCode, 0, String.concat(stdout, stderr));
});

/**
 * Opens the Launcher built in the folder with these variables as its whole environment, and closes it with the scope
 * where the test has not: gives the Launcher and its page.
 */
export const openedLauncher = Effect.fnUntraced(function* (folder: string, env: { readonly [name: string]: string }) {
  const executablePath = yield* Effect.fromOption(electronPath());

  const application = yield* Effect.acquireRelease(
    Effect.promise(() => {
      return _electron.launch({
        args: [`${LAUNCHER_FOLDER}/${folder}/dist/server/index.js`],
        env,
        executablePath,
      });
    }),
    (opened) => {
      return Effect.promise(() => {
        return opened.close();
      });
    },
  );

  const page = yield* Effect.promise(() => {
    return application.firstWindow();
  });

  return {
    application,
    page,
  };
});

/**
 * Waits until the page shows the screen with the title.
 */
export const screenShown = (page: Page, name: string) => {
  return Effect.promise(() => {
    return page
      .getByRole('heading', {
        name,
      })
      .waitFor();
  });
};

/**
 * Where the title of the screen stands, in pixels from the window's upper edge.
 */
export const titleTop = (page: Page) => {
  return Effect.promise(() => {
    return page.getByRole('heading').evaluate((title) => {
      return title.getBoundingClientRect().top;
    });
  });
};

/**
 * Presses the button with the words.
 */
export const pressed = (page: Page, name: string) => {
  return Effect.promise(() => {
    return page
      .getByRole('button', {
        name,
      })
      .click();
  });
};

/**
 * The timeline of the Show.
 */
export const timelineOf = (page: Page) => {
  return page.getByRole('slider', {
    name: 'Moment of the Show',
  });
};

/**
 * Moves the paused Show to its end from the keyboard, and loads the page again once that is answered, which then shows
 * what the Stage was told and not what the page still held. A page that loads again breaks off a command under way.
 */
export const soughtToEnd = Effect.fnUntraced(function* (page: Page) {
  const timeline = timelineOf(page);
  const atEnd = timeline.and(page.locator('[aria-valuetext="1:30 of 1:30"]'));

  yield* Effect.promise(() => {
    return Promise.all([page.waitForResponse(/\/show\/transport/u), timeline.press('End')]);
  });
  yield* Effect.promise(() => {
    return page.reload();
  });
  yield* Effect.promise(() => {
    return atEnd.waitFor();
  });
});

/**
 * Waits until the Launcher's process has ended: gives its exit code.
 */
const processEnded = (application: ElectronApplication) => {
  return Effect.callback<null | number>((resume) => {
    application.process().once('exit', (code) => {
      resume(Effect.succeed(code));
    });
  });
};

/**
 * Quits the Launcher as its menu does, and waits until its process has ended: gives its exit code.
 */
export const quit = Effect.fnUntraced(function* (application: ElectronApplication) {
  // The Launcher may be gone before it answers the call, which then fails: its exit code says how it went.
  const asked = Effect.tryPromise({
    catch: Function.constVoid,
    try: () => {
      return application.evaluate(quitInElectron);
    },
  }).pipe(Effect.ignore);

  const [exitCode] = yield* Effect.all([processEnded(application), asked], {
    concurrency: 'unbounded',
  });

  return exitCode;
});
