import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, Function, Option, Schema } from 'effect';
import type { Page } from 'playwright';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageVersion } from '#src/features/install/model/stage-release.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { electronPath } from '#tests/helpers/electron.ts';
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
 * Variables of the environment a Launcher is opened in.
 */
type Variables = { readonly [Name in string]: string };

/**
 * Writes the state the stand-in is held in.
 */
const encodeSnapshot = Schema.encodeEffect(HeldState);

/**
 * A Launcher whose Stage waits to be started.
 */
const READY = {
  install: InstallState.cases.Installed.make({
    version: StageVersion.make('1.4.0'),
  }),
  run: StageRun.cases.Stopped.make({}),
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
 * The variable that holds the stand-in in the state, none where it plays its part.
 */
const holding = Effect.fnUntraced(function* (state: typeof HeldState.Type) {
  const held = yield* encodeSnapshot(state);

  return {
    STAND_IN_STATE: held,
  };
});

/**
 * Opens the stand-in, held in the state where there is one: gives its page, its folder and what the stand-in for Sentry
 * was sent. Without the variables of its address it is a build that can report to nobody.
 */
const opened = Effect.fnUntraced(function* (state: Option.Option<typeof HeldState.Type>, variablesFor: (address: string) => Variables) {
  const build = yield* buildLauncher(STAND_IN);
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const { address, sent } = yield* sentryServer;
  const held = yield* Effect.transposeOption(Option.map(state, holding));

  const { page } = yield* openedLauncher(build, {
    STAND_IN_FOLDER: folder,
    ...Option.getOrUndefined(held),
    ...variablesFor(address),
  });

  return {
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

// The live clock, so that a build or a program that hangs is ended.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('the question of reports in Electron', (it) => {
  it.effect.skipIf(Option.isNone(electronPath()))(
    'takes the place of a ready Stage, is answered from the keyboard, and stays answered in the line at the top',
    () => {
      return Effect.gen(function* () {
        const { choice, page, sent } = yield* opened(Option.some(READY), reportingTo);

        yield* screenShown(page, 'Tell us what goes wrong?');
        yield* focused(page, 'Tell us what goes wrong?');

        const beforeAnswer = yield* sent;

        assert.strictEqual(beforeAnswer, '');

        yield* keyed(page, 'Shift+Tab');
        yield* focused(page, 'Start the Stage');
        yield* keyed(page, 'Tab');
        yield* focused(page, 'Yes, send reports');
        yield* keyed(page, 'Tab');
        yield* focused(page, 'No, send nothing');
        yield* keyed(page, 'Enter');
        yield* screenShown(page, 'The Stage is ready');
        yield* focused(page, 'Reports are off');

        const kept = yield* choice;

        assert.include(kept, 'false');
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'opens as settings from the line at the top, from where an answer, "Close" and Escape all lead back',
    () => {
      return Effect.gen(function* () {
        const { choice, page } = yield* opened(Option.some(READY), reportingTo);

        yield* pressed(page, 'No, send nothing');
        yield* pressed(page, 'Reports are off');
        yield* focused(page, 'Reports are off');
        yield* keyed(page, 'Tab');
        yield* focused(page, 'Turn them on');
        yield* keyed(page, 'Enter');
        yield* screenShown(page, 'The Stage is ready');
        yield* focused(page, 'Reports are on');

        const changed = yield* choice;

        assert.include(changed, 'true');

        yield* pressed(page, 'Reports are on');
        yield* pressed(page, 'Close');
        yield* screenShown(page, 'The Stage is ready');
        yield* pressed(page, 'Reports are on');
        yield* screenShown(page, 'Reports are on');
        yield* keyed(page, 'Escape');
        yield* screenShown(page, 'The Stage is ready');
        yield* focused(page, 'Reports are on');
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'stays where the answer could not be kept, and says so',
    () => {
      return Effect.gen(function* () {
        const { fileSystem, folder, page } = yield* opened(Option.some(READY), reportingTo);

        yield* fileSystem.makeDirectory(`${folder}/reports.json/in-the-way`, {
          recursive: true,
        });
        yield* pressed(page, 'Yes, send reports');

        yield* Effect.promise(() => {
          return page.getByRole('status').getByText('Your choice could not be saved.').waitFor();
        });
        yield* screenShown(page, 'Tell us what goes wrong?');
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'holds nothing up: leaves the warning alone, sends nothing meanwhile, and is back once the Stage has closed',
    () => {
      return Effect.gen(function* () {
        const { page, sent } = yield* opened(Option.none(), reportingTo);

        yield* screenShown(page, 'Tell us what goes wrong?');
        yield* pressed(page, 'Start the Stage');
        yield* screenShown(page, 'This Show has flashing lights');
        yield* focused(page, 'This Show has flashing lights');

        const isAsked = yield* Effect.promise(() => {
          return page
            .getByRole('button', {
              name: 'Yes, send reports',
            })
            .isVisible();
        });

        assert.isFalse(isAsked);

        yield* pressed(page, 'Close the Stage');
        yield* screenShown(page, 'Tell us what goes wrong?');

        const unanswered = yield* sent;

        assert.strictEqual(unanswered, '');
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'is not there in a build that has nowhere to report to',
    () => {
      return Effect.gen(function* () {
        const { page } = yield* opened(Option.some(READY), Function.constant({}));

        yield* screenShown(page, 'The Stage is ready');

        const mentions = yield* countOf(page, 'eports');

        assert.strictEqual(mentions, 0);
      });
    },
    RUN_TIMEOUT,
  );
});
