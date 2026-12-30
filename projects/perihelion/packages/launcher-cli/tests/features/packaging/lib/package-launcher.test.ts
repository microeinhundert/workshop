import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import type { Options } from '@electron/packager';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Layer, MutableRef, Option, Path } from 'effect';

import { packageLauncher } from '#src/features/packaging/lib/package-launcher.ts';
import { WHOLE_LAUNCHER_APP } from '#tests/helpers/whole-launcher-app.ts';

/**
 * A program every Mac has and nothing else: the test is skipped without it, since only a Mac's `tar` packs an app.
 */
const CODESIGN = '/usr/bin/codesign';

layer(Layer.merge(NodeServices.layer, WHOLE_LAUNCHER_APP))('packageLauncher', (it) => {
  it.effect('has the Launcher made of its own Electron, and packs what the packager made', ({ skip }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      if (!(yield* fileSystem.exists(CODESIGN))) {
        return skip();
      }

      const made = yield* temporaryDirectory({
        'Perihelion-darwin-arm64/Perihelion.app/Contents/MacOS/Perihelion': '#!/bin/sh\n',
      });

      const asked = MutableRef.make<Option.Option<Options>>(Option.none());

      const packed = yield* packageLauncher(
        (options) => {
          MutableRef.set(asked, Option.some(options));

          return Promise.resolve([path.join(made, 'Perihelion-darwin-arm64')]);
        },
        {
          electron: '45.0.0',
          folder: '/launcher',
          version: '1.4.0',
        },
      );

      const { appVersion, dir, electronVersion } = yield* Effect.fromOption(MutableRef.get(asked));

      const archives = Array.map(packed, ({ archive }) => {
        return archive;
      });

      assert.deepStrictEqual([dir, appVersion, electronVersion], ['/launcher', '1.4.0', '45.0.0']);
      assert.deepStrictEqual(archives, [path.join(made, 'perihelion-launcher-1.4.0.tar.gz')]);
    });
  });
});
