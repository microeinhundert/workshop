import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Duration, Effect, FileSystem, Function, Option, String } from 'effect';
import { ChildProcess } from 'effect/process';
import { _electron, type ElectronApplication, type Page } from 'playwright';

import { electronPath } from '#tests/helpers/electron.ts';
import { quitInElectron, reachInPage } from '#tests/helpers/in-electron.ts';

/**
 * The Launcher's folder, two above this test's.
 */
const LAUNCHER_FOLDER = `${import.meta.dirname}/../..`;

/**
 * How long the build, Electron's start, the whole run and its end may take together on a loaded machine.
 */
const RUN_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * Builds the Launcher with its stand-ins, as React Router's command does it for the real one.
 */
const buildStandIn = Effect.gen(function* () {
  const { exitCode, stderr, stdout } = yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'react-router', 'build', 'tests/stand-in'], {
      cwd: LAUNCHER_FOLDER,
      forceKillAfter: WRITE_GRACE,
      stdin: 'ignore',
    }),
  );

  assert.strictEqual(exitCode, 0, String.concat(stdout, stderr));
});

/**
 * Opens the Launcher in a folder of its own, and closes it with the scope where the test has not: gives the Launcher,
 * and what lets its download end.
 */
const openedLauncher = Effect.fnUntraced(function* (executablePath: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const finishFile = `${folder}/finish`;

  const application = yield* Effect.acquireRelease(
    Effect.promise(() => {
      return _electron.launch({
        args: [`${LAUNCHER_FOLDER}/tests/stand-in/dist/server/index.js`],
        env: {
          STAND_IN_FINISH_FILE: finishFile,
          STAND_IN_FOLDER: folder,
        },
        executablePath,
      });
    }),
    (opened) => {
      return Effect.promise(() => {
        return opened.close();
      });
    },
  );

  return {
    application,
    finishDownload: fileSystem.writeFileString(finishFile, ''),
  };
});

/**
 * Waits until the page shows the screen with the title.
 */
const screenShown = (page: Page, name: string) => {
  return Effect.promise(() => {
    return page
      .getByRole('heading', {
        name,
      })
      .waitFor();
  });
};

/**
 * Presses the button with the words.
 */
const pressed = (page: Page, name: string) => {
  return Effect.promise(() => {
    return page
      .getByRole('button', {
        name,
      })
      .click();
  });
};

/**
 * Moves the paused Show to its end from the keyboard, and loads the page again, which then shows what the Stage was
 * told and not what the page still held.
 */
const soughtToEnd = Effect.fnUntraced(function* (page: Page) {
  const timeline = page.getByRole('slider', {
    name: 'Moment of the Show',
  });

  const atEnd = timeline.and(page.locator('[aria-valuetext="1:30 of 1:30"]'));

  yield* Effect.promise(() => {
    return timeline.press('End');
  });
  yield* Effect.promise(() => {
    return atEnd.waitFor();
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
const quit = Effect.fnUntraced(function* (application: ElectronApplication) {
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

// The live clock, so that a build or a program that hangs is ended.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('the Launcher in Electron', (it) => {
  it.effect.skipIf(Option.isNone(electronPath()))(
    'downloads the Stage, starts it, warns, plays and seeks its Show, and quits',
    () => {
      return Effect.gen(function* () {
        yield* buildStandIn;

        const executablePath = yield* Effect.fromOption(electronPath());
        const { application, finishDownload } = yield* openedLauncher(executablePath);

        const page = yield* Effect.promise(() => {
          return application.firstWindow();
        });

        yield* screenShown(page, 'Downloading the Stage');
        yield* finishDownload;
        yield* screenShown(page, 'The Stage is ready');

        const reach = yield* Effect.promise(() => {
          return page.evaluate(reachInPage);
        });

        assert.deepStrictEqual(reach, {
          hasNode: false,
          opened: null,
          origin: 'launcher://app',
          outside: 404,
        });

        yield* pressed(page, 'Start the Stage');
        yield* screenShown(page, 'This Show has flashing lights');
        yield* pressed(page, 'Play with softened flashes');
        yield* screenShown(page, 'The Show is playing');

        yield* pressed(page, 'Pause');
        yield* screenShown(page, 'The Show is paused');
        yield* soughtToEnd(page);

        const exitCode = yield* quit(application);

        assert.strictEqual(exitCode, 0);
      });
    },
    RUN_TIMEOUT,
  );
});
