import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { exitedWith, standInSpawner, temporaryDirectory, unspawnableSpawner } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, Stream } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { InnerPath } from '#src/features/version-list/model/version.ts';
import { holdsFile, unpackArchive } from '#src/shared/api/archive-unpacking.ts';
import { UnpackingRanOutOfSpace } from '#src/shared/model/unpacking-failures.ts';
import { packedArchive } from '#tests/helpers/packed-archive.ts';

/**
 * The program of the stand-in inside its archive.
 */
const PROGRAM = InnerPath.make('Viewer.app/Contents/MacOS/Viewer');

/**
 * A spawner whose every program says that the disk is full, and fails.
 */
const FULL_DISK_SPAWNER = standInSpawner(exitedWith(ChildProcessSpawner.ExitCode(1)), Stream.encodeText(Stream.make('Viewer: Write failed: No space left on device\n')));

/**
 * The archive of a stand-in, and an empty folder to unpack it into.
 */
const packedViewer = Effect.gen(function* () {
  const folder = yield* temporaryDirectory();

  const file = yield* packedArchive({
    files: {
      [PROGRAM]: '#!/bin/sh\n',
    },
    name: 'viewer.tar.gz',
    program: PROGRAM,
  });

  return {
    file,
    folder,
  };
});

layer(NodeServices.layer)('Unpacking an archive', (it) => {
  it.effect('keeps the modes and the links it holds', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { file, folder } = yield* packedViewer;

      yield* unpackArchive(file, folder);
      const { mode } = yield* fileSystem.stat(path.join(folder, PROGRAM));
      const link = yield* fileSystem.readLink(path.join(folder, 'Viewer.app', 'Contents', 'Current'));

      assert.strictEqual(mode & 0o777, 0o755);
      assert.strictEqual(link, 'MacOS/Viewer');
    });
  });

  it.effect('says of a file that is no archive that the program refused it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file, folder } = yield* packedViewer;

      yield* fileSystem.writeFileString(file, 'no archive');
      const failure = yield* Effect.flip(unpackArchive(file, folder));

      assert.strictEqual(failure._tag, 'UnpackingRefused');
      assert.isNotEmpty(failure.message);
    });
  });

  it.effect('says that the disk ran out of room where the program does', () => {
    return Effect.gen(function* () {
      const { file, folder } = yield* packedViewer;
      const failure = yield* Effect.flip(unpackArchive(file, folder)).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, FULL_DISK_SPAWNER));

      deepStrictEqual(failure, UnpackingRanOutOfSpace.make({}));
    });
  });

  it.effect('says nothing about the archive where the program cannot be started', () => {
    return Effect.gen(function* () {
      const { file, folder } = yield* packedViewer;
      const failure = yield* Effect.flip(unpackArchive(file, folder)).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner));

      assert.strictEqual(failure._tag, 'UnpackingUnfinished');
      assert.match(failure.message, /^\/usr\/bin\/tar /u);
    });
  });

  it.effect.each([
    {
      holds: true,
      path: 'Viewer.app/notes.txt',
    },
    {
      holds: false,
      path: 'Viewer.app',
    },
    {
      holds: false,
      path: 'Viewer.app/other.txt',
    },
  ])('says whether the folder holds the file $path: $holds', ({ holds, path }) => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'Viewer.app/notes.txt': 'abc',
      });

      const found = yield* holdsFile(folder, path);

      assert.strictEqual(found, holds);
    });
  });
});
