import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { hangingSpawner, recordingSpawner, temporaryDirectory, unspawnableSpawner } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, FileSystem, Path } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { AppSeal } from '#src/shared/api/app-seal.ts';
import { unpackArchive } from '#src/shared/api/archive-unpacking.ts';
import { CODESIGN, ran, sealedApp } from '#tests/helpers/sealed-app.ts';

/**
 * Checks the seal of an app.
 */
const checked = (app: string) => {
  return AppSeal.use((appSeal) => {
    return appSeal.check(app);
  }).pipe(provideBuilt(AppSeal.layerNoDeps));
};

layer(NodeServices.layer)('AppSeal', (it) => {
  it.effect('holds for a sealed app that was packed as the refusal says, and unpacked', ({ skip }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      if (!(yield* fileSystem.exists(CODESIGN))) {
        return skip();
      }

      const { app, folder } = yield* sealedApp;
      const target = yield* temporaryDirectory();
      const archive = path.join(folder, 'editor.tar.gz');

      // What the Finder leaves on a file, which breaks the seal where it is packed.
      yield* ran('/usr/bin/xattr', ['-wx', 'com.apple.FinderInfo', '0000000000000000040000000000000000000000000000000000000000000000', path.join(app, 'Contents/Resources/en/text')]);
      yield* ran('/usr/bin/tar', ['--no-xattrs', '--no-mac-metadata', '-czf', archive, '-C', folder, 'Editor.app']);
      yield* unpackArchive(archive, target);

      const failure = yield* Effect.flip(checked(app));

      yield* checked(path.join(target, 'Editor.app'));

      assert.strictEqual(failure._tag, 'SealBroken');
    });
  });

  it.effect('is broken where a file of the app was changed, which is told without the path of the app', ({ skip }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      if (!(yield* fileSystem.exists(CODESIGN))) {
        return skip();
      }

      const { app } = yield* sealedApp;

      yield* fileSystem.writeFileString(path.join(app, 'Contents/Resources/en/text'), 'other\n');
      const failure = yield* Effect.flip(checked(app));

      assert.strictEqual(failure._tag, 'SealBroken');
      assert.strictEqual(failure.message, 'a sealed resource is missing or invalid');
    });
  });

  it.effect('is asked of the Mac for everything inside the app', () => {
    return Effect.gen(function* () {
      const { spawned, spawner } = yield* Effect.provideService(recordingSpawner, ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner);

      yield* checked('/apps/Viewer.app').pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner), Effect.flip);
      const commands = yield* spawned;

      deepStrictEqual(commands, [`${CODESIGN} --verify --deep --strict /apps/Viewer.app`]);
    });
  });

  it.effect('is unchecked where the machine has no program for it', () => {
    return Effect.gen(function* () {
      const failure = yield* checked('/apps/Viewer.app').pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner), Effect.flip);

      assert.strictEqual(failure._tag, 'SealUnchecked');
      assert.include(failure.message, `${CODESIGN} could not be run`);
    });
  });

  it.effect('is unchecked where the program does not end', () => {
    return Effect.gen(function* () {
      const fiber = yield* checked('/apps/Viewer.app').pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, hangingSpawner), Effect.flip, Effect.forkChild);

      yield* TestClock.adjust(Duration.minutes(15));
      const failure = yield* Fiber.join(fiber);

      assert.strictEqual(failure._tag, 'SealUnchecked');
    });
  });
});
