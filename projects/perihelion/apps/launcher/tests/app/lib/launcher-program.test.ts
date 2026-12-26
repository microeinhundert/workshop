import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Deferred, Duration, Effect, Fiber, FileSystem, Function, Layer, Schedule } from 'effect';

import { runLauncher } from '#src/app/lib/launcher-program.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import { type FakeShell, fakeShell } from '#tests/helpers/fake-shell.ts';
import { stillStageLayer } from '#tests/helpers/recorded-stage.ts';
import { buildOf } from '#tests/helpers/server-build.ts';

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

  return Layer.merge(stillStageLayer(InstallState.cases.Checking.make({})), closingLayer);
};

/**
 * Runs a Launcher in a folder of its own, beside the test.
 */
const runningLauncher = Effect.fnUntraced(function* ({ record, shell }: FakeShell, isClosed: Deferred.Deferred<void>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  const launcher = runLauncher(shell, {
    build: buildOf({}),
    clientFolder: folder,
    services: closingServices(record, isClosed),
  });

  return yield* launcher.pipe(Effect.provideService(LauncherFolder, folder), Effect.forkScoped);
});

/**
 * Waits until the deed is done.
 */
const doneOnce = ({ deeds }: FakeShell, deed: string) => {
  return Effect.repeat(Effect.sync(deeds), {
    schedule: Schedule.spaced(Duration.millis(5)),
    until: Array.contains(deed),
  });
};

// The live clock, so that the waits for what the Launcher does beside the test run on.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('runLauncher', (it) => {
  it.effect('answers the page over its own scheme, and comes to the front when it is opened again', () => {
    return Effect.gen(function* () {
      const electron = fakeShell(true);
      const isClosed = yield* Deferred.make<void>();

      yield* Deferred.succeed(isClosed, undefined);
      yield* runningLauncher(electron, isClosed);
      yield* doneOnce(electron, 'loaded launcher://app/');
      electron.reopen();

      assert.deepStrictEqual(electron.deeds(), ['launcher answered', 'loaded launcher://app/', 'window restored', 'window shown', 'window focused']);
    });
  });

  it.effect('holds the quit back until its window, its routes and then its services have closed', () => {
    return Effect.gen(function* () {
      const electron = fakeShell(true);
      const isClosed = yield* Deferred.make<void>();
      const running = yield* runningLauncher(electron, isClosed);

      yield* doneOnce(electron, 'loaded launcher://app/');

      assert.isTrue(electron.quit());

      yield* doneOnce(electron, 'services closing');

      assert.isTrue(electron.quit());

      yield* Deferred.succeed(isClosed, undefined);
      yield* Fiber.join(running);

      assert.deepStrictEqual(electron.deeds(), ['launcher answered', 'loaded launcher://app/', 'window closed', 'launcher closed', 'services closing', 'services closed']);
      assert.isFalse(electron.quit());
    });
  });

  it.effect('ends at once where a Launcher runs already', () => {
    return Effect.gen(function* () {
      const electron = fakeShell(false);
      const isClosed = yield* Deferred.make<void>();
      const running = yield* runningLauncher(electron, isClosed);

      yield* Fiber.join(running);

      assert.deepStrictEqual(electron.deeds(), []);
    });
  });
});
