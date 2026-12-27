import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, Function, Option, Schema } from 'effect';
import type { ElectronApplication, Page } from 'playwright';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageVersion } from '#src/features/install/model/stage-release.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { electronPath } from '#tests/helpers/electron.ts';
import { reportsOutOfPlace, shrinkInElectron } from '#tests/helpers/in-electron.ts';
import { buildLauncher, openedLauncher, pressed, screenShown } from '#tests/helpers/opened-launcher.ts';
import { sentryServer } from '#tests/helpers/sentry-server.ts';
import { HeldState } from '#tests/stand-in/stand-in-services.ts';

/**
 * The folder of the Launcher with stand-ins.
 */
const STAND_IN = 'tests/stand-in';

/**
 * How long the build, Electron's start, the whole run and its end may take together on a loaded machine.
 */
const RUN_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * How long the name takes to make room, and the words to appear in it.
 */
const OPENING = Duration.seconds(1);

/**
 * Variables of the environment a Launcher is opened in.
 */
type Variables = { readonly [Name in string]: string };

/**
 * Writes the state the stand-in is held in.
 */
const encodeSnapshot = Schema.encodeEffect(HeldState);

/**
 * An installed Stage.
 */
const INSTALLED = InstallState.cases.Installed.make({
  version: StageVersion.make('1.4.0'),
});

/**
 * A Launcher whose Stage waits to be started.
 */
const READY = {
  install: INSTALLED,
  run: StageRun.cases.Stopped.make({}),
};

/**
 * A Launcher whose Stage waits for the answer to its warning.
 */
const WARNING = {
  install: INSTALLED,
  run: StageRun.cases.Running.make({
    isFlashWarningGiven: false,
    isPlaying: false,
    seconds: 0,
  }),
};

/**
 * The variables of a build that reports to the address.
 */
const reportingTo = (address: string): Variables => {
  return {
    PERIHELION_SENTRY_DSN: address,
  };
};

/**
 * Opens the stand-in in the state: gives its page, its folder and what the stand-in for Sentry was sent. Without the
 * variables of its address it is a build that can report to nobody.
 */
const opened = Effect.fnUntraced(function* (state: typeof HeldState.Type, variablesFor: (address: string) => Variables) {
  const build = yield* buildLauncher(STAND_IN);
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const { address, sent } = yield* sentryServer;
  const held = yield* encodeSnapshot(state);

  const { application, page } = yield* openedLauncher(build, {
    STAND_IN_FOLDER: folder,
    STAND_IN_STATE: held,
    ...variablesFor(address),
  });

  return {
    application,
    choice: fileSystem.readFileString(`${folder}/reports.json`),
    fileSystem,
    folder,
    page,
    sent,
  };
});

/**
 * Waits until what has the focus says the words.
 */
const focused = (page: Page, words: string) => {
  return Effect.promise(() => {
    return page.waitForFunction((wanted) => {
      return document.activeElement?.textContent === wanted;
    }, words);
  });
};

/**
 * Presses a key.
 */
const keyed = (page: Page, key: string) => {
  return Effect.promise(() => {
    return page.keyboard.press(key);
  });
};

/**
 * How many of the page's elements hold the words.
 */
const countOf = (page: Page, words: string) => {
  return Effect.promise(() => {
    return page.getByText(words).count();
  });
};

/**
 * Makes the window as small as it goes.
 */
const shrunk = (application: ElectronApplication) => {
  return Effect.promise(() => {
    return application.evaluate(shrinkInElectron);
  });
};

/**
 * What stands out of the window or on something else, once nothing moves any more.
 */
const outOfPlace = Effect.fnUntraced(function* (page: Page) {
  yield* Effect.sleep(OPENING);

  return yield* Effect.promise(() => {
    return page.evaluate(reportsOutOfPlace);
  });
});

// The live clock, so that a build or a program that hangs is ended.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('the question of reports in Electron', (it) => {
  it.effect.skipIf(Option.isNone(electronPath()))(
    'waits beside a ready Stage, is answered from the keyboard, and stays answered in the line at the top',
    () => {
      return Effect.gen(function* () {
        const { choice, page, sent } = yield* opened(READY, reportingTo);

        yield* screenShown(page, 'Tell us what goes wrong?');
        yield* focused(page, 'The Stage is ready');

        const beforeAnswer = yield* sent;

        assert.strictEqual(beforeAnswer, '');

        yield* keyed(page, 'Tab');
        yield* focused(page, 'Start the Stage');
        yield* keyed(page, 'Tab');
        yield* focused(page, 'Yes, send reports');
        yield* keyed(page, 'Tab');
        yield* focused(page, 'No, send nothing');
        yield* keyed(page, 'Enter');
        yield* focused(page, 'Reports are off');

        const kept = yield* choice;

        assert.include(kept, 'false');

        yield* keyed(page, 'Enter');
        yield* focused(page, 'Reports are off');
        yield* keyed(page, 'Tab');
        yield* focused(page, 'Turn them on');
        yield* keyed(page, 'Enter');
        yield* screenShown(page, 'Reports are on');
        yield* focused(page, 'Turn them off');
        yield* keyed(page, 'Escape');
        yield* focused(page, 'Reports are on');

        const changed = yield* choice;

        assert.include(changed, 'true');
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'stays open where the answer could not be kept, and says so clear of the screen in the smallest window',
    () => {
      return Effect.gen(function* () {
        const { application, fileSystem, folder, page } = yield* opened(READY, reportingTo);

        yield* shrunk(application);
        yield* fileSystem.makeDirectory(`${folder}/reports.json/in-the-way`, {
          recursive: true,
        });
        yield* pressed(page, 'Yes, send reports');

        yield* Effect.promise(() => {
          return page.getByText('Your choice could not be saved.').waitFor();
        });

        const misplaced = yield* outOfPlace(page);

        assert.deepStrictEqual(misplaced, []);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'offers a no again until it is kept, though nothing is sent meanwhile',
    () => {
      return Effect.gen(function* () {
        const { choice, fileSystem, folder, page } = yield* opened(READY, reportingTo);

        yield* pressed(page, 'Yes, send reports');
        yield* pressed(page, 'Reports are on');
        yield* fileSystem.remove(`${folder}/reports.json`);
        yield* fileSystem.makeDirectory(`${folder}/reports.json/in-the-way`, {
          recursive: true,
        });
        yield* pressed(page, 'Turn them off');
        yield* screenShown(page, 'Reports are off');

        yield* Effect.promise(() => {
          return page.getByText('Your choice could not be saved.').waitFor();
        });

        yield* fileSystem.remove(`${folder}/reports.json`, {
          recursive: true,
        });
        yield* pressed(page, 'Turn them off');

        yield* Effect.promise(() => {
          return page.getByText('Turn them on').waitFor();
        });

        const kept = yield* choice;

        assert.include(kept, 'false');
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'leaves the warning of flashing light alone, where the line at the top opens it inside the smallest window',
    () => {
      return Effect.gen(function* () {
        const { application, page } = yield* opened(WARNING, reportingTo);

        yield* shrunk(application);
        yield* screenShown(page, 'This Show has flashing lights');

        const isAsked = yield* Effect.promise(() => {
          return page
            .getByRole('button', {
              name: 'Yes, send reports',
            })
            .isVisible();
        });

        assert.isFalse(isAsked);

        yield* pressed(page, 'Reports are off');
        yield* focused(page, 'Tell us what goes wrong?');

        const misplaced = yield* outOfPlace(page);

        assert.deepStrictEqual(misplaced, []);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'is not there in a build that has nowhere to report to',
    () => {
      return Effect.gen(function* () {
        const { page } = yield* opened(READY, Function.constant({}));

        yield* screenShown(page, 'The Stage is ready');

        const mentions = yield* countOf(page, 'eports');

        assert.strictEqual(mentions, 0);
      });
    },
    RUN_TIMEOUT,
  );
});
