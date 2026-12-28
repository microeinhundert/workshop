import { InstallState } from '@microeinhundert/updates';
import { Array, Deferred, Duration, Effect, FileSystem, Function, Layer, Schedule } from 'effect';

import { runLauncher } from '#src/app/lib/launcher-program.ts';
import { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import type { FakeShell } from '#tests/helpers/fake-shell.ts';
import { stillReportsLayer } from '#tests/helpers/recorded-reports.ts';
import { stillStageLayer } from '#tests/helpers/recorded-stage.ts';
import { buildOf } from '#tests/helpers/server-build.ts';
import { PRIVATE_LAUNCHER, stillUpdateLayer } from '#tests/helpers/this-launcher.ts';

/**
 * The services of a Launcher, which begin to close with it and have closed once the deferred is done.
 */
const closingServices = (record: FakeShell['record'], isClosed: Deferred.Deferred<void>) => {
  /**
   * Closes once it may, and writes down its beginning and its end.
   */
  const closing = Effect.gen(function* () {
    record('services closing');
    yield* Deferred.await(isClosed);
    record('services closed');
  });

  const closingLayer = Layer.effectDiscard(Effect.addFinalizer(Function.constant(closing)));

  return Layer.mergeAll(stillStageLayer(InstallState.cases.Checking.make({})), stillUpdateLayer(), closingLayer);
};

/**
 * Runs a Launcher in a folder of its own, beside the test: gives its fiber and the path of its log.
 */
export const runningLauncher = Effect.fnUntraced(function* ({ record, shell }: FakeShell, isClosed: Deferred.Deferred<void>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  const launcher = runLauncher(shell, {
    build: buildOf({}),
    clientFolder: folder,
    reports: stillReportsLayer,
    services: closingServices(record, isClosed),
  });

  return {
    log: `${folder}/launcher.log`,
    running: yield* launcher.pipe(Effect.provideService(LauncherFolder, folder), Effect.provideService(ThisLauncher, PRIVATE_LAUNCHER), Effect.forkScoped),
  };
});

/**
 * Waits until the deed is done.
 */
export const doneOnce = ({ deeds }: FakeShell, deed: string) => {
  return Effect.repeat(Effect.sync(deeds), {
    schedule: Schedule.spaced(Duration.millis(5)),
    until: Array.contains(deed),
  });
};
