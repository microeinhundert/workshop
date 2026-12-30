import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory, unspawnableSpawner } from '@microeinhundert/test-kit';
import { AppManifest, AppSeal } from '@microeinhundert/updates/mac-app';
import { fileSha256 } from '@microeinhundert/updates/signing';
import { BROKEN_SEAL, CODE_HASH, statedManifest } from '@microeinhundert/updates/testing';
import { Array, ByteSize, Effect, FileSystem, Layer, Option, Path, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { packedLauncher } from '#src/features/packaging/lib/packed-launcher.ts';
import { LAUNCHER_FACTS, WHOLE_LAUNCHER_APP } from '#tests/helpers/whole-launcher-app.ts';

/**
 * A program every Mac has and nothing else: a test that packs is skipped without
 * it, since only a Mac's `tar` can leave out what a Mac keeps beside a file.
 */
const CODESIGN = '/usr/bin/codesign';

/**
 * What the packager leaves: a folder with the app, and files of Electron's beside it.
 */
const packagedFolder = Effect.gen(function* () {
  const path = yield* Path.Path;

  const parent = yield* temporaryDirectory({
    'Perihelion-darwin-arm64/LICENSE': 'Electron\n',
    'Perihelion-darwin-arm64/Perihelion.app/Contents/MacOS/Perihelion': '#!/bin/sh\n',
    'Perihelion-darwin-arm64/version': '45.0.0\n',
  });

  return {
    folder: path.join(parent, 'Perihelion-darwin-arm64'),
    parent,
  };
});

/**
 * The names in an archive.
 */
const namesIn = Effect.fnUntraced(function* (archive: string) {
  const { stdout } = yield* runProcess(
    ChildProcess.make('/usr/bin/tar', ['-tzf', archive], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  return Array.filter(String.split(stdout, '\n'), String.isNonEmpty);
});

layer(Layer.merge(NodeServices.layer, WHOLE_LAUNCHER_APP))('packedLauncher', (it) => {
  it.effect('packs the app alone beside its folder, and says what a Version of it is signed with', ({ skip }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      if (!(yield* fileSystem.exists(CODESIGN))) {
        return skip();
      }

      const { folder, parent } = yield* packagedFolder;
      const packed = yield* packedLauncher(folder);
      const archive = path.join(parent, 'perihelion-launcher-1.4.0.tar.gz');
      const names = yield* namesIn(archive);
      const { size } = yield* fileSystem.stat(archive);
      const sha256 = yield* fileSha256(archive);
      const left = yield* fileSystem.readDirectory(parent);

      deepStrictEqual(names, ['Perihelion.app/', 'Perihelion.app/Contents/', 'Perihelion.app/Contents/MacOS/', 'Perihelion.app/Contents/MacOS/Perihelion']);
      deepStrictEqual(left, ['Perihelion-darwin-arm64', 'perihelion-launcher-1.4.0.tar.gz']);
      deepStrictEqual(packed, {
        app: path.join(folder, 'Perihelion.app'),
        archive,
        codeHash: CODE_HASH,
        minimumSystem: '13.0',
        sha256,
        size: ByteSize.toNumberUnsafe(size),
        version: '1.4.0',
      });
    });
  });

  it.effect('packs no app that does not say which version it is and which macOS it needs', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { folder, parent } = yield* packagedFolder;

      const manifest = statedManifest({
        ...LAUNCHER_FACTS,
        minimumSystem: Option.none(),
      });

      const { message } = yield* Effect.flip(Effect.provideService(packedLauncher(folder), AppManifest, manifest));
      const left = yield* fileSystem.readDirectory(parent);

      assert.strictEqual(message, `The Perihelion.app in ${folder} was not packed: it does not say which version it is and which macOS it needs`);
      deepStrictEqual(left, ['Perihelion-darwin-arm64']);
    });
  });

  it.effect('packs no app whose seal is broken', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { folder, parent } = yield* packagedFolder;
      const { message } = yield* Effect.flip(Effect.provideService(packedLauncher(folder), AppSeal, BROKEN_SEAL));
      const left = yield* fileSystem.readDirectory(parent);

      assert.strictEqual(message, `The Perihelion.app in ${folder} was not packed: a sealed resource is missing or invalid`);
      deepStrictEqual(left, ['Perihelion-darwin-arm64']);
    });
  });

  it.effect('says which program is missing where the machine has no tar of its own', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { folder, parent } = yield* packagedFolder;
      const { message } = yield* Effect.flip(Effect.provideService(packedLauncher(folder), ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner));
      const left = yield* fileSystem.readDirectory(parent);

      assert.include(message, 'was not packed: /usr/bin/tar ');
      deepStrictEqual(left, ['Perihelion-darwin-arm64']);
    });
  });

  it.effect('leaves no archive of an app that could not be packed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const parent = yield* temporaryDirectory();
      const { message } = yield* Effect.flip(packedLauncher(path.join(parent, 'Perihelion-darwin-arm64')));
      const left = yield* fileSystem.readDirectory(parent);

      assert.include(message, 'was not packed: /usr/bin/tar says ');
      deepStrictEqual(left, []);
    });
  });
});
