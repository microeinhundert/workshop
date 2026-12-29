import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { AppUpdateState, InstallState, UpdateState, VersionNumber } from '@microeinhundert/updates';
import { Duration, Effect, FileSystem, Option, Schema } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { electronPath } from '#tests/helpers/electron.ts';
import { holdStopInPage, posterInPage, shrinkInElectron } from '#tests/helpers/in-electron.ts';
import { endedBy, openedLauncher, pressed, screenShown, titleTop } from '#tests/helpers/opened-launcher.ts';
import { builtLauncher } from '#tests/helpers/served-builds.ts';
import { HeldState } from '#tests/stand-in/stand-in-services.ts';

/**
 * How long the build, Electron's start and the run may take together on a loaded machine.
 */
const RUN_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * Writes the state the stand-in is held in.
 */
const encodeSnapshot = Schema.encodeEffect(HeldState);

/**
 * The state of a Launcher whose Show plays, and whose Stage refuses to pause it.
 */
const PLAYING: typeof HeldState.Type = {
  hasMoved: false,
  install: InstallState.cases.Installed.make({
    version: VersionNumber.make('1.4.0'),
  }),
  isOpeningPlayed: true,
  launcherUpdate: AppUpdateState.cases.Idle.make({}),
  run: StageRun.cases.Running.make({
    isFlashWarningGiven: true,
    isPlaying: true,
    seconds: 31,
  }),
  update: UpdateState.cases.Idle.make({}),
  voice: 'ready',
};

/**
 * Opens the Launcher held in this state, with a folder of its own to keep its files in.
 */
const heldLauncher = Effect.fnUntraced(function* (snapshot: typeof HeldState.Type) {
  const build = yield* builtLauncher('tests/stand-in');
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const state = yield* encodeSnapshot(snapshot);

  return yield* openedLauncher(build, {
    STAND_IN_FOLDER: folder,
    STAND_IN_STATE: state,
  });
});

// The live clock, so that a build or a program that hangs is ended.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('the Launcher in Electron, held in one state', (it) => {
  it.effect.skipIf(Option.isNone(electronPath()))(
    'quits when it is asked to restart for a newer Launcher, after its notice said that this closes the Stage',
    () => {
      return Effect.gen(function* () {
        const { application, page } = yield* heldLauncher({
          ...PLAYING,
          launcherUpdate: AppUpdateState.cases.Ready.make({
            version: VersionNumber.make('0.2.0'),
          }),
        });

        yield* pressed(page, 'New Launcher ready');
        yield* Effect.promise(() => {
          return page.getByText('Restarting closes the Stage.').waitFor();
        });

        const restart = page.getByRole('button', {
          name: 'Restart to update',
        });

        const exitCode = yield* endedBy(application, () => {
          return restart.click();
        });

        assert.strictEqual(exitCode, 0);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'says what was refused in place of the words, and then offers nothing while the Stage closes',
    () => {
      return Effect.gen(function* () {
        const { application, page } = yield* heldLauncher(PLAYING);

        yield* Effect.promise(() => {
          return application.evaluate(shrinkInElectron);
        });
        yield* screenShown(page, 'The Show is playing');

        const topBefore = yield* titleTop(page);

        yield* pressed(page, 'Pause');
        yield* Effect.promise(() => {
          return page.getByRole('status').getByText('That didn’t work.').waitFor();
        });

        const topAfter = yield* titleTop(page);

        const refused = yield* Effect.promise(() => {
          return page.evaluate(posterInPage);
        });

        yield* Effect.promise(() => {
          return page.evaluate(holdStopInPage);
        });
        yield* pressed(page, 'Close the Stage');
        yield* screenShown(page, 'Closing the Stage');

        const closing = yield* Effect.promise(() => {
          return page.evaluate(posterInPage);
        });

        assert.strictEqual(topAfter, topBefore, 'the title moved as the refusal appeared');
        assert.deepStrictEqual(refused, {
          controls: 3,
          words: ['That didn’t work. Try again,', 'or close the Stage and start it again.'],
        });
        assert.deepStrictEqual(closing, {
          controls: 0,
          words: ['Its window closes too.', 'You can start it again from here.'],
        });
      });
    },
    RUN_TIMEOUT,
  );
});
