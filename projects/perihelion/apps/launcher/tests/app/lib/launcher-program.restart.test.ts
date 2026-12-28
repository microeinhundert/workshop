import { layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { inRealTime } from '@microeinhundert/test-kit';
import { AppUpdateState, InstallState } from '@microeinhundert/updates';
import { INSTALL_PLATFORM } from '@microeinhundert/updates/testing';
import { Array, Deferred, Effect, Function, Layer, MutableRef } from 'effect';

import { runLauncher } from '#src/app/lib/launcher-program.ts';
import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import { type FakeShell, fakeShell } from '#tests/helpers/fake-shell.ts';
import { type AppLauncher, NEWER_LAUNCHER, offeredLauncher, statesTo, updateLayer, whileOpen } from '#tests/helpers/launcher-updates.ts';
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
 * Asks for the restart once the newer Launcher is ready and the window is there, as a person does.
 */
const restartOnceReady = Effect.fnUntraced(function* (electron: FakeShell, opened: Deferred.Deferred<LauncherUpdate['Service']>) {
  const update = yield* Deferred.await(opened);

  yield* statesTo('Ready')(update);
  yield* doneOnce(electron, 'loaded launcher://app/');
  yield* update.restart;
});

/**
 * Runs the program in the folder of a Launcher until a person restarts it.
 */
const ranUntilRestart = Effect.fnUntraced(function* ({ folder, identity }: AppLauncher, electron: FakeShell) {
  const opened = yield* Deferred.make<LauncherUpdate['Service']>();

  const openedLayer = Layer.effectDiscard(
    Effect.flatMap(LauncherUpdate, (update) => {
      return Deferred.succeed(opened, update);
    }),
  ).pipe(Layer.provideMerge(updateLayer), Layer.provide(INSTALL_PLATFORM));

  const run = runLauncher(electron.shell, {
    build: buildOf({}),
    clientFolder: folder,
    reports: stillReportsLayer,
    services: Layer.merge(runningStageLayer(electron), openedLayer),
  }).pipe(Effect.provideService(LauncherFolder, folder), Effect.provideService(ThisLauncher, identity));

  yield* Effect.all([run, restartOnceReady(electron, opened)], {
    concurrency: 'unbounded',
    discard: true,
  }).pipe(inRealTime('the run of the Launcher'));
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('runLauncher, asked to restart for a newer Launcher', (it) => {
  it.effect('quits as its menu does, with the Stage closed, and has the newer one ready the next time', () => {
    return Effect.gen(function* () {
      const launcher = yield* offeredLauncher;
      const electron = fakeShell(true);

      yield* ranUntilRestart(launcher, electron);

      deepStrictEqual(electron.deeds(), ['launcher answered', 'loaded launcher://app/', 'window closed', 'launcher closed', 'Stage closed']);

      MutableRef.set(launcher.server.asked, []);
      const states = yield* whileOpen(launcher, statesTo('Ready'));

      assertSome(
        Array.last(states),
        AppUpdateState.cases.Ready.make({
          version: NEWER_LAUNCHER,
        }),
      );
      deepStrictEqual(MutableRef.get(launcher.server.asked), []);
    });
  });
});
