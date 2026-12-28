import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { PROCESS_GRACE, provideBuilt, runProcess, unindent } from '@microeinhundert/effect-kit';
import { hangingSpawner, recordingSpawner, temporaryDirectory, unspawnableSpawner } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, FileSystem, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { AppSeal } from '#src/shared/api/app-seal.ts';
import { unpackArchive } from '#src/shared/api/archive-unpacking.ts';

/**
 * The program that seals an app and checks its seal, which only macOS has.
 */
const CODESIGN = '/usr/bin/codesign';

/**
 * What an app says of itself, without which it cannot be sealed.
 */
const APP_MANIFEST = unindent`
  <?xml version="1.0" encoding="UTF-8"?>
  <plist version="1.0"><dict>
  <key>CFBundleExecutable</key><string>Viewer</string>
  <key>CFBundleIdentifier</key><string>invalid.example.viewer</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  </dict></plist>
`;

/**
 * Runs a program to its end.
 */
const ran = (program: string, args: readonly string[]) => {
  return runProcess(
    ChildProcess.make(program, args, {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
};

/**
 * Checks the seal of an app.
 */
const checked = (app: string) => {
  return AppSeal.use((appSeal) => {
    return appSeal.check(app);
  }).pipe(provideBuilt(AppSeal.layerNoDeps));
};

/**
 * A folder that holds a sealed app, and the path of the app in it.
 */
const sealedApp = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folder = yield* temporaryDirectory({
    'Viewer.app/Contents/Info.plist': APP_MANIFEST,
    'Viewer.app/Contents/Resources/en/text': 'viewer\n',
  });

  const app = path.join(folder, 'Viewer.app');
  const programs = path.join(app, 'Contents', 'MacOS');

  yield* fileSystem.makeDirectory(programs);
  yield* fileSystem.copyFile('/usr/bin/true', path.join(programs, 'Viewer'));
  yield* ran(CODESIGN, ['--force', '--sign', '-', app]);

  return {
    app,
    folder,
  };
});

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
      const archive = path.join(folder, 'viewer.tar.gz');

      // What the Finder leaves on a file, which breaks the seal where it is packed.
      yield* ran('/usr/bin/xattr', ['-wx', 'com.apple.FinderInfo', '0000000000000000040000000000000000000000000000000000000000000000', path.join(app, 'Contents/Resources/en/text')]);
      yield* ran('/usr/bin/tar', ['--no-xattrs', '--no-mac-metadata', '-czf', archive, '-C', folder, 'Viewer.app']);
      yield* unpackArchive(archive, target);

      const failure = yield* Effect.flip(checked(app));

      yield* checked(path.join(target, 'Viewer.app'));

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
