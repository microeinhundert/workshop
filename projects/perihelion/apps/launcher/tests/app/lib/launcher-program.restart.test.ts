import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { inRealTime, writeFiles } from '@microeinhundert/test-kit';
import { InstallState } from '@microeinhundert/updates';
import { INSTALL_PLATFORM, withUnusedHandOver } from '@microeinhundert/updates/testing';
import { Deferred, Effect, FileSystem, Function, Layer, Option, String } from 'effect';

import { runLauncher } from '#src/app/lib/launcher-program.ts';
import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import { type FakeShell, fakeShell } from '#tests/helpers/fake-shell.ts';
import { type AppLauncher, begunChange, misplacedLauncher, NEWER_LAUNCHER, offeredLauncher, STAND_IN_MAC, statesTo, updateLayer, whileOpen } from '#tests/helpers/launcher-updates.ts';
import { stillReportsLayer } from '#tests/helpers/recorded-reports.ts';
import { stillStageLayer } from '#tests/helpers/recorded-stage.ts';
import { doneOnce } from '#tests/helpers/running-launcher.ts';
import { buildOf } from '#tests/helpers/server-build.ts';

/**
 * A Stage that runs, and says that it was closed as its Launcher closes.
 */
const runningStageLayer = ({ record }: FakeShell) => {
  const closed = Effect.sync(() => {
    record('Stage closed');
  });

  return Layer.merge(stillStageLayer(InstallState.cases.Checking.make({})), Layer.effectDiscard(Effect.addFinalizer(Function.constant(closed))));
};

/**
 * The update of a Launcher once it is open.
 */
type OpenedUpdate = Deferred.Deferred<LauncherUpdate['Service']>;

/**
 * Asks for the restart once the newer Launcher is ready and the window is there, as a person does.
 */
const restartOnceReady = Effect.fnUntraced(function* (electron: FakeShell, opened: OpenedUpdate) {
  const update = yield* Deferred.await(opened);

  yield* statesTo('Ready')(update);
  yield* doneOnce(electron, 'loaded launcher://app/');
  yield* update.restart;
});

/**
 * Asks for the move once the Launcher knows that it cannot update where it is and the window is there, as a person
 * does.
 */
const moveOnceStuck = Effect.fnUntraced(function* (electron: FakeShell, opened: OpenedUpdate) {
  const update = yield* Deferred.await(opened);

  yield* statesTo('NotPossible')(update);
  yield* doneOnce(electron, 'loaded launcher://app/');
  yield* update.move;
});

/**
 * Runs the program in the folder of a Launcher until it ends by itself, and completes the deferred with its update once
 * that is there.
 */
const ranToEnd = ({ folder, identity }: AppLauncher, electron: FakeShell, opened: OpenedUpdate) => {
  const openedLayer = Layer.effectDiscard(
    Effect.flatMap(LauncherUpdate, (update) => {
      return Deferred.succeed(opened, update);
    }),
  ).pipe(Layer.provideMerge(updateLayer), Layer.provide(INSTALL_PLATFORM));

  return runLauncher(electron.shell, {
    build: buildOf({}),
    clientFolder: folder,
    reports: stillReportsLayer,
    services: Layer.merge(runningStageLayer(electron), openedLayer),
  }).pipe(Effect.provideService(LauncherFolder, folder), Effect.provideService(ThisLauncher, identity), withUnusedHandOver, inRealTime('the run of the Launcher'));
};

/**
 * Whether a change to the {@link NEWER_LAUNCHER} has begun, which its script makes once this process has ended.
 */
const hasBegunChange = (launcher: AppLauncher) => {
  return Effect.map(begunChange(launcher), Option.exists(String.includes(`"version":"${NEWER_LAUNCHER}"`)));
};

layer(Layer.provideMerge(STAND_IN_MAC, INSTALL_PLATFORM), {
  excludeTestServices: true,
})('runLauncher, where another Launcher takes over', (it) => {
  it.effect('has it take the place where a restart is asked for, and quits as its menu does, with the Stage closed', () => {
    return Effect.gen(function* () {
      const launcher = yield* offeredLauncher;
      const electron = fakeShell(true);
      const opened = yield* Deferred.make<LauncherUpdate['Service']>();

      yield* Effect.all([ranToEnd(launcher, electron, opened), restartOnceReady(electron, opened)], {
        concurrency: 'unbounded',
        discard: true,
      });

      const hasBegun = yield* hasBegunChange(launcher);

      deepStrictEqual(electron.deeds(), ['launcher answered', 'loaded launcher://app/', 'window closed', 'launcher closed', 'Stage closed']);
      assert.isTrue(hasBegun);
    });
  });

  it.effect('has one that an earlier opening left ready take the place as it starts, and ends before a window opens', () => {
    return Effect.gen(function* () {
      const launcher = yield* offeredLauncher;

      yield* whileOpen(launcher, statesTo('Ready'));

      const electron = fakeShell(true);
      const opened = yield* Deferred.make<LauncherUpdate['Service']>();

      yield* ranToEnd(launcher, electron, opened);

      const hasBegun = yield* hasBegunChange(launcher);

      deepStrictEqual(electron.deeds(), []);
      assert.isTrue(hasBegun);
    });
  });

  it.effect('logs what it finds of an earlier change as it starts, also where it opens no window', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const launcher = yield* offeredLauncher;

      yield* whileOpen(launcher, statesTo('Ready'));
      yield* writeFiles(launcher.folder, {
        'launcher/hand-over/trial.json': 'half a rec',
      });

      const electron = fakeShell(true);
      const opened = yield* Deferred.make<LauncherUpdate['Service']>();

      yield* ranToEnd(launcher, electron, opened);

      const log = yield* fileSystem.readFileString(`${launcher.folder}/launcher.log`);

      assert.include(log, 'hand_over_record_not_read');
    });
  });

  it.effect('touches nothing of the update where a Launcher runs already', () => {
    return Effect.gen(function* () {
      const launcher = yield* offeredLauncher;

      yield* whileOpen(launcher, statesTo('Ready'));

      const electron = fakeShell(false);
      const opened = yield* Deferred.make<LauncherUpdate['Service']>();

      yield* ranToEnd(launcher, electron, opened);

      const hasBegun = yield* hasBegunChange(launcher);

      assert.isFalse(hasBegun);
    });
  });

  it.effect('moves to the Applications folder where a person asks for it, and quits as its menu does, with the Stage closed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { launcher, moved } = yield* misplacedLauncher;
      const electron = fakeShell(true);
      const opened = yield* Deferred.make<LauncherUpdate['Service']>();

      yield* Effect.all([ranToEnd(launcher, electron, opened), moveOnceStuck(electron, opened)], {
        concurrency: 'unbounded',
        discard: true,
      });

      const hasMoved = yield* fileSystem.exists(moved);

      deepStrictEqual(electron.deeds(), ['launcher answered', 'loaded launcher://app/', 'window closed', 'launcher closed', 'Stage closed']);
      assert.isTrue(hasMoved);
    });
  });
});
