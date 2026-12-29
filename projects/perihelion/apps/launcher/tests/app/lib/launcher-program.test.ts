import { assert, layer } from '@effect/vitest';
import { InstallState } from '@microeinhundert/updates';
import { Deferred, Effect, Fiber, FileSystem, Function, Layer } from 'effect';

import { runLauncher } from '#src/app/lib/launcher-program.ts';
import { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import { fakeShell } from '#tests/helpers/fake-shell.ts';
import { stillReportsLayer } from '#tests/helpers/recorded-reports.ts';
import { stillStageLayer } from '#tests/helpers/recorded-stage.ts';
import { doneOnce, runningLauncher } from '#tests/helpers/running-launcher.ts';
import { buildOf } from '#tests/helpers/server-build.ts';
import { PRIVATE_LAUNCHER, stillUpdateLayer } from '#tests/helpers/this-launcher.ts';
import { LAUNCHER_MACHINE } from '#tests/helpers/whole-launcher-app.ts';

/**
 * Runs a Launcher whose services also do what the layer does, and
 * quits it once its page is there: gives how it ended, and its log.
 */
const endedWith = Effect.fnUntraced(function* (addedLayer: Layer.Layer<never>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const electron = fakeShell(true);

  const launcher = runLauncher(electron.shell, {
    build: buildOf({}),
    clientFolder: folder,
    reports: stillReportsLayer,
    services: Layer.mergeAll(stillStageLayer(InstallState.cases.Checking.make({})), stillUpdateLayer(), addedLayer),
  });

  const quitting = Effect.andThen(doneOnce(electron, 'loaded launcher://app/'), Effect.sync(electron.quit));

  yield* Effect.forkScoped(quitting);

  const exit = yield* launcher.pipe(Effect.provideService(LauncherFolder, folder), Effect.provideService(ThisLauncher, PRIVATE_LAUNCHER), Effect.exit);
  const log = yield* fileSystem.readFileString(`${folder}/launcher.log`);

  return {
    exit: exit._tag,
    log,
  };
});

// The live clock, so that the waits for what the Launcher does beside the test run on.
layer(LAUNCHER_MACHINE, {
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

  it.effect('quits with its window', () => {
    return Effect.gen(function* () {
      const electron = fakeShell(true);
      const isClosed = yield* Deferred.make<void>();

      yield* Deferred.succeed(isClosed, undefined);

      const { running } = yield* runningLauncher(electron, isClosed);

      yield* doneOnce(electron, 'loaded launcher://app/');
      electron.closeWindow();
      yield* Fiber.join(running);

      assert.include(electron.deeds(), 'services closed');
    });
  });

  it.effect.each([
    {
      addedLayer: Layer.effectDiscard(Effect.die('a lamp burst')),
      name: 'open',
    },
    {
      addedLayer: Layer.effectDiscard(Effect.addFinalizer(Function.constant(Effect.die('a lamp burst')))),
      name: 'close',
    },
  ])('fails, and logs why, where its services crash as they $name', ({ addedLayer }) => {
    return Effect.gen(function* () {
      const { exit, log } = yield* endedWith(addedLayer);

      assert.strictEqual(exit, 'Failure');
      assert.include(log, 'launcher_crashed');
      assert.include(log, 'a lamp burst');
    });
  });

  it.effect('ends well, and logs no crash, where nothing goes wrong', () => {
    return Effect.gen(function* () {
      const { exit, log } = yield* endedWith(Layer.empty);

      assert.strictEqual(exit, 'Success');
      assert.notInclude(log, 'launcher_crashed');
    });
  });

  it.effect('holds the quit back until its window, its scheme and then its services have closed', () => {
    return Effect.gen(function* () {
      const electron = fakeShell(true);
      const isClosed = yield* Deferred.make<void>();
      const { running } = yield* runningLauncher(electron, isClosed);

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
      const { running } = yield* runningLauncher(electron, isClosed);

      yield* Fiber.join(running);

      assert.deepStrictEqual(electron.deeds(), []);
    });
  });
});
