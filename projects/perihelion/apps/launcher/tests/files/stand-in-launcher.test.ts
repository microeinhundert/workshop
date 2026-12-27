import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, Number, Option, Path, Schema } from 'effect';
import type { Page } from 'playwright';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageVersion } from '#src/features/install/model/stage-release.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { electronPath } from '#tests/helpers/electron.ts';
import { foldersInElectron, knobFromLight, outOfWindow, reachInPage, seekInPage, shrinkInElectron, sizesInElectron } from '#tests/helpers/in-electron.ts';
import { buildLauncher, openedLauncher, pressed, quit, screenShown, soughtToEnd, timelineOf, titleTop } from '#tests/helpers/opened-launcher.ts';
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
 * The moment the playing Show is moved to, in seconds.
 */
const SOUGHT = 60;

/**
 * How high the strip with the window's own buttons is, in pixels.
 */
const WINDOW_BUTTONS = 48;

/**
 * Writes the state the stand-in is held in.
 */
const encodeSnapshot = Schema.encodeEffect(HeldState);

/**
 * The state of a Launcher whose Stage waits for the answer to its warning.
 */
const WARNING = {
  install: InstallState.cases.Installed.make({
    version: StageVersion.make('1.4.0'),
  }),
  run: StageRun.cases.Running.make({
    isFlashWarningGiven: false,
    isPlaying: false,
    seconds: 0,
  }),
};

/**
 * Moves the playing Show on, which tells where it is before it obeys: gives every moment the timeline showed from then
 * until the Show had played on from there.
 */
const soughtWhilePlaying = (page: Page) => {
  return Effect.promise(() => {
    return timelineOf(page).evaluate(seekInPage, {
      end: SOUGHT + 1,
      start: SOUGHT,
    });
  });
};

// The live clock, so that a build or a program that hangs is ended.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('the Launcher in Electron', (it) => {
  it.effect.skipIf(Option.isNone(electronPath()))(
    'downloads the Stage, starts it, warns, plays and seeks its Show, and quits',
    () => {
      return Effect.gen(function* () {
        const build = yield* buildLauncher(STAND_IN);
        const fileSystem = yield* FileSystem.FileSystem;
        const folder = yield* fileSystem.makeTempDirectoryScoped();
        const finishFile = `${folder}/finish`;

        const { application, page } = yield* openedLauncher(build, {
          STAND_IN_FINISH_FILE: finishFile,
          STAND_IN_FOLDER: folder,
        });

        yield* screenShown(page, 'Downloading the Stage');

        const topOfDownload = yield* titleTop(page);

        yield* fileSystem.writeFileString(finishFile, '');
        yield* screenShown(page, 'The Stage is ready');

        const topOfReady = yield* titleTop(page);

        assert.strictEqual(topOfReady, topOfDownload, 'the title moved from one screen to the next');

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

        const moments = yield* soughtWhilePlaying(page);

        assert.isAtLeast(Number.ReducerMin.combineAll(moments), SOUGHT, 'the timeline fell back behind where it was moved to');

        yield* pressed(page, 'Pause');
        yield* screenShown(page, 'The Show is paused');

        const apart = yield* Effect.promise(() => {
          return timelineOf(page).evaluate(knobFromLight);
        });

        assert.isAtMost(apart, 0.5, 'the knob left the edge of the light');

        yield* soughtToEnd(page);

        const exitCode = yield* quit(application);

        assert.strictEqual(exitCode, 0);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'keeps the warning in sight in the smallest window where the Stage refuses its answer',
    () => {
      return Effect.gen(function* () {
        const build = yield* buildLauncher(STAND_IN);
        const fileSystem = yield* FileSystem.FileSystem;
        const folder = yield* fileSystem.makeTempDirectoryScoped();
        const state = yield* encodeSnapshot(WARNING);

        const { application, page } = yield* openedLauncher(build, {
          STAND_IN_FOLDER: folder,
          STAND_IN_STATE: state,
        });

        yield* Effect.promise(() => {
          return application.evaluate(shrinkInElectron);
        });
        yield* pressed(page, 'Play with softened flashes');

        yield* Effect.promise(() => {
          return page.getByText('That didn’t work.').waitFor();
        });

        const isWarned = yield* Effect.promise(() => {
          return page.getByText('photosensitive epilepsy').isVisible();
        });

        const outside = yield* Effect.promise(() => {
          return page.evaluate(outOfWindow, WINDOW_BUTTONS);
        });

        assert.isTrue(isWarned);
        assert.deepStrictEqual(outside, []);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'keeps its window between its smallest and its largest size, where it is zoomed too',
    () => {
      return Effect.gen(function* () {
        const build = yield* buildLauncher(STAND_IN);
        const { application, page } = yield* openedLauncher(build, {});

        yield* screenShown(page, 'The Stage is ready');

        const [sizes] = yield* Effect.promise(() => {
          return application.evaluate(sizesInElectron);
        });

        assert.isDefined(sizes);

        // A small screen holds the window below its largest size.
        const largest = [Number.min(1440, sizes.room.width), Number.min(900, sizes.room.height)];

        assert.deepStrictEqual(sizes.smallest, [960, 600]);
        assert.deepStrictEqual(sizes.largest, largest);
        assert.deepStrictEqual(sizes.zoomed, largest);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'keeps its files in a temporary folder where none is named, and removes it as it closes',
    () => {
      return Effect.gen(function* () {
        const build = yield* buildLauncher(STAND_IN);
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const { application, page } = yield* openedLauncher(build, {});

        yield* screenShown(page, 'The Stage is ready');

        const { folder, temporary } = yield* Effect.promise(() => {
          return application.evaluate(foldersInElectron);
        });

        const isUsed = yield* fileSystem.exists(folder);
        const exitCode = yield* quit(application);
        const isLeft = yield* fileSystem.exists(folder);

        assert.strictEqual(path.dirname(folder), path.resolve(temporary));
        assert.isTrue(isUsed);
        assert.strictEqual(exitCode, 0);
        assert.isFalse(isLeft, folder);
      });
    },
    RUN_TIMEOUT,
  );
});
