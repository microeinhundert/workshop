import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import type { Options } from '@electron/packager';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, MutableRef, Path } from 'effect';

import { packageOptions } from '#src/features/packaging/lib/package-options.ts';
import { packagedApp } from '#src/features/packaging/lib/packaged-electron-app.ts';
import { FusesRefused } from '#src/features/packaging/model/electron-fuses-failures.ts';
import { EXPECTED_FUSES, fusesOf, KNOWN_FUSES, programText } from '#tests/helpers/electron-fuses.ts';

/**
 * Where an unpacked Electron holds its fuses.
 */
const FRAMEWORK = 'Electron.app/Contents/Frameworks/Electron Framework.framework/Electron Framework';

/**
 * The options the Launcher is packaged with.
 */
const OPTIONS = packageOptions('/launcher', {
  electron: '45.0.0',
  launcher: '1.4.0',
});

/**
 * A stand-in for the packager that has unpacked an Electron into the folder: it
 * calls what is to be done with it, then writes down that it goes on to sign.
 */
const packagerOf = (buildPath: string, isSigned: MutableRef.MutableRef<boolean>) => {
  return ({ afterExtract = [] }: Options) => {
    const hooks = Array.map(afterExtract, (hook) => {
      return Promise.resolve(
        hook({
          arch: 'arm64',
          buildPath,
          electronVersion: '45.0.0',
          platform: 'darwin',
        }),
      );
    });

    return Promise.all(hooks).then(() => {
      MutableRef.set(isSigned, true);

      return [buildPath];
    });
  };
};

layer(NodeServices.layer)('packagedApp', (it) => {
  it.effect('sets the fuses of the unpacked Electron, before the packager signs it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const isSigned = MutableRef.make(false);

      const folder = yield* temporaryDirectory({
        [FRAMEWORK]: programText(KNOWN_FUSES),
      });

      const folders = yield* packagedApp(packagerOf(folder, isSigned), OPTIONS);
      const fuses = yield* fusesOf(path.join(folder, FRAMEWORK));

      assert.deepStrictEqual(folders, [folder]);
      assert.deepStrictEqual(fuses, EXPECTED_FUSES);
      assert.isTrue(MutableRef.get(isSigned));
    });
  });

  it.effect('makes no app where a fuse cannot be set', () => {
    return Effect.gen(function* () {
      const isSigned = MutableRef.make(false);

      const folder = yield* temporaryDirectory({
        [FRAMEWORK]: programText(KNOWN_FUSES + 1),
      });

      const failure = yield* Effect.flip(packagedApp(packagerOf(folder, isSigned), OPTIONS));

      assert.instanceOf(failure, FusesRefused);
      assert.include(failure.message, `has ${KNOWN_FUSES + 1} fuses`);
      assert.isFalse(MutableRef.get(isSigned));
    });
  });

  it.effect('crashes where the packager itself does', () => {
    return Effect.gen(function* () {
      const crash = new Error('no Electron to unpack');

      const defect = yield* packagedApp(() => {
        return Promise.reject(crash);
      }, OPTIONS).pipe(Effect.catchDefect(Effect.succeed));

      assert.strictEqual(defect, crash);
    });
  });
});
