import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, Option, Schema } from 'effect';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageVersion } from '#src/features/install/model/stage-release.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { electronPath } from '#tests/helpers/electron.ts';
import { holdStopInPage, screenInPage, shrinkInElectron } from '#tests/helpers/in-electron.ts';
import { buildLauncher, openedLauncher, pressed, screenShown, titleTop } from '#tests/helpers/opened-launcher.ts';

/**
 * How long the build, Electron's start and the run may take together on a loaded machine.
 */
const RUN_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * Writes the state the stand-in is held in.
 */
const encodeSnapshot = Schema.encodeEffect(Schema.fromJsonString(LauncherSnapshot));

/**
 * The state of a Launcher whose Show plays, and whose Stage refuses to pause it.
 */
const PLAYING = {
  install: InstallState.cases.Installed.make({
    version: StageVersion.make('1.4.0'),
  }),
  run: StageRun.cases.Running.make({
    isFlashWarningGiven: true,
    isPlaying: true,
    seconds: 31,
  }),
};

// The live clock, so that a build or a program that hangs is ended.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('the Launcher in Electron, with a Stage that refuses and takes its time', (it) => {
  it.effect.skipIf(Option.isNone(electronPath()))(
    'says what was refused in place of the note, and then offers nothing while the Stage closes',
    () => {
      return Effect.gen(function* () {
        const build = yield* buildLauncher('tests/stand-in');
        const fileSystem = yield* FileSystem.FileSystem;
        const folder = yield* fileSystem.makeTempDirectoryScoped();
        const state = yield* encodeSnapshot(PLAYING);

        const { application, page } = yield* openedLauncher(build, {
          STAND_IN_FOLDER: folder,
          STAND_IN_STATE: state,
        });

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
          return page.evaluate(screenInPage);
        });

        yield* Effect.promise(() => {
          return page.evaluate(holdStopInPage);
        });
        yield* pressed(page, 'Close the Stage');
        yield* screenShown(page, 'Closing the Stage');

        const closing = yield* Effect.promise(() => {
          return page.evaluate(screenInPage);
        });

        assert.strictEqual(topAfter, topBefore, 'the title moved as the refusal appeared');
        assert.deepStrictEqual(refused, {
          controls: 3,
          isNameCovered: false,
          words: ['That didn’t work. Try again, or close the Stage and start it again.'],
        });
        assert.deepStrictEqual(closing, {
          controls: 0,
          isNameCovered: false,
          words: ['Its window closes too. You can start it again from here.'],
        });
      });
    },
    RUN_TIMEOUT,
  );
});
