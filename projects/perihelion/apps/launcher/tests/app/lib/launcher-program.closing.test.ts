import { assert, layer } from '@effect/vitest';
import { Deferred, Duration, Effect, Fiber, FileSystem } from 'effect';
import { TestClock } from 'effect/testing';

import { fakeShell } from '#tests/helpers/fake-shell.ts';
import { doneOnce, runningLauncher } from '#tests/helpers/running-launcher.ts';
import { LAUNCHER_MACHINE } from '#tests/helpers/whole-launcher-app.ts';

/**
 * Longer than the Launcher waits for what it closes.
 */
const TOO_LONG = Duration.minutes(1);

layer(LAUNCHER_MACHINE)('runLauncher, whose services never close', (it) => {
  it.effect('lets the app quit all the same, and logs that it did', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const electron = fakeShell(true);
      const isClosed = yield* Deferred.make<void>();
      const { log, running } = yield* runningLauncher(electron, isClosed);

      // Live clock: the Launcher opens its log on the real disk, which no test clock moves on.
      yield* TestClock.withLive(doneOnce(electron, 'loaded launcher://app/'));
      electron.quit();
      // Live clock: the window closes in Electron's events, which no test clock moves on.
      yield* TestClock.withLive(doneOnce(electron, 'services closing'));
      yield* TestClock.adjust(TOO_LONG);
      yield* Fiber.join(running);

      const text = yield* fileSystem.readFileString(log);

      assert.notInclude(electron.deeds(), 'services closed');
      assert.isFalse(electron.quit());
      assert.include(text, 'launcher_quit_unfinished');
    });
  });
});
