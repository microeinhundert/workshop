import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { exitedWith, hangingSpawner, inRealTime, overridingFileSystem, standInSpawner, unspawnableSpawner } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, Function, MutableRef, Option, Path, PlatformError, Schedule, Stream } from 'effect';
import { HttpClient } from 'effect/http';
import { ChildProcessSpawner } from 'effect/process';

import { DiskFull, LibraryUnusable } from '#src/features/install/model/install-failures.ts';
import { SourceFault } from '#src/features/version-list/model/source-failures.ts';
import { InnerPath } from '#src/features/version-list/model/version.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { describedIn, freshApp, listOtherwise, offer, opened, openedToEnd, tamper } from '#tests/helpers/install-runs.ts';
import { failureOf, failureTag, kindsOf, statesToEnd } from '#tests/helpers/install-states.ts';
import { packagedViewer } from '#tests/helpers/packaged-viewer.ts';

/**
 * The SHA-256 of the text `abc`, from the standard's own examples.
 */
const ABC_SHA256 = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

/**
 * Room for the viewer of a test and its archive.
 */
const ROOM = 1_000_000_000;

/**
 * A spawner whose every program says that the disk is full, and fails.
 */
const FULL_DISK_SPAWNER = standInSpawner(exitedWith(ChildProcessSpawner.ExitCode(1)), Stream.encodeText(Stream.make('Viewer: Write failed: No space left on device\n')));

/**
 * What a disk that takes no more answers a program that writes: the platform names no reason of its own for it.
 */
const writeRefused = () => {
  return PlatformError.systemError({
    _tag: 'Unknown',
    description: 'ENOSPC: no space left on device, write',
    method: 'open',
    module: 'FileSystem',
  });
};

/**
 * An app whose server offers a packaged viewer.
 */
const offeredApp = Effect.gen(function* () {
  const app = yield* freshApp;
  const viewer = yield* packagedViewer();

  yield* offer(app, viewer);

  return app;
});

/**
 * The names of what lies in a folder of the app's library, none where the folder is not there.
 */
const namesIn = Effect.fnUntraced(function* (folder: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const names = yield* absentWhenMissing(fileSystem.readDirectory(path.join(folder, name)));

  return Option.getOrElse(names, Array.empty<string>);
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Unpacking a Version', (it) => {
  it.effect('installs a whole Version after it was closed in the middle of unpacking', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* offeredApp;
      const halfway = path.join(app.folder, 'unpacking', 'content', 'halfway');

      const halfUnpacked = fileSystem.writeFileString(halfway, '').pipe(
        Effect.retry({
          schedule: Schedule.spaced(Duration.millis(10)),
        }),
        inRealTime('the beginning of the unpacking'),
      );

      yield* opened(app, Function.constant(halfUnpacked)).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, hangingSpawner));
      const versions = yield* namesIn(app.folder, 'versions');
      const { installed, states } = yield* openedToEnd(app);
      const { executable } = yield* Effect.fromOption(installed);
      const content = yield* fileSystem.readDirectory(path.join(app.folder, 'versions', '1.0.0', 'content'));
      const isThere = yield* fileSystem.exists(executable);

      deepStrictEqual(versions, []);
      assertNone(failureOf(states));
      assert.isTrue(isThere);
      deepStrictEqual(content, ['Viewer.app']);
      assert.strictEqual(MutableRef.get(app.server.asked).length, 1);
    });
  });

  it.effect.each([
    {
      left: 'unpacking',
    },
    {
      left: 'versions/1.0.0',
    },
  ])('has the room that a Version which is not whole takes in $left', ({ left }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* offeredApp;
      const remains = path.join(app.folder, left);

      yield* fileSystem.makeDirectory(remains, {
        recursive: true,
      });
      MutableRef.set(app.free, 0);

      const freeing = overridingFileSystem(fileSystem, {
        remove: (removed, options) => {
          return Effect.tap(fileSystem.remove(removed, options), () => {
            return Effect.sync(() => {
              if (removed === remains) {
                MutableRef.set(app.free, ROOM);
              }
            });
          });
        },
      });

      const states = yield* opened(app, statesToEnd).pipe(Effect.provideService(FileSystem.FileSystem, freeing));

      assertNone(failureOf(states));
    });
  });

  it.effect('keeps the archive where the program that unpacks cannot be started', () => {
    return Effect.gen(function* () {
      const app = yield* offeredApp;
      const { sha256 } = yield* describedIn(app);
      const states = yield* opened(app, statesToEnd).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner));
      const archives = yield* namesIn(app.folder, 'archives');

      assertSome(failureTag(states), 'LibraryUnusable');
      deepStrictEqual(archives, [sha256]);
    });
  });

  it.effect('asks for room, and keeps the archive, where the disk fills up while it unpacks', () => {
    return Effect.gen(function* () {
      const app = yield* offeredApp;
      const { sha256, unpackedSize } = yield* describedIn(app);
      const states = yield* opened(app, statesToEnd).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, FULL_DISK_SPAWNER));
      const archives = yield* namesIn(app.folder, 'archives');
      const unpacking = yield* namesIn(app.folder, 'unpacking');

      assertSome(
        failureOf(states),
        DiskFull.make({
          missing: unpackedSize,
        }),
      );
      deepStrictEqual(archives, [sha256]);
      deepStrictEqual(unpacking, []);
    });
  });

  it.effect('throws away an archive without the program the list names', () => {
    return Effect.gen(function* () {
      const app = yield* offeredApp;

      yield* listOtherwise(app, {
        program: InnerPath.make('Viewer.app/Contents/MacOS/Other'),
      });
      const states = yield* opened(app, statesToEnd);
      const archives = yield* namesIn(app.folder, 'archives');
      const versions = yield* namesIn(app.folder, 'versions');

      deepStrictEqual(kindsOf(states), ['Checking', 'Downloading', 'Unpacking', 'Failed']);
      assertSome(failureTag(states), 'ArchiveDamaged');
      deepStrictEqual(archives, []);
      deepStrictEqual(versions, []);
    });
  });

  it.effect('throws away a file that is the one the list names, but no archive', () => {
    return Effect.gen(function* () {
      const app = yield* offeredApp;

      yield* listOtherwise(app, {
        sha256: ABC_SHA256,
        size: 3,
      });
      tamper(app, () => {
        return new TextEncoder().encode('abc');
      });
      const states = yield* opened(app, statesToEnd);
      const archives = yield* namesIn(app.folder, 'archives');

      deepStrictEqual(kindsOf(states), ['Checking', 'Downloading', 'Unpacking', 'Failed']);
      assertSome(failureTag(states), 'ArchiveDamaged');
      deepStrictEqual(archives, []);
    });
  });

  it.effect.each([
    {
      free: 0,
      tag: 'DiskFull',
    },
    {
      free: ROOM,
      tag: 'LibraryUnusable',
    },
  ])('says $tag where a write fails with $free bytes free', ({ free, tag }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const app = yield* offeredApp;

      const failing = overridingFileSystem(fileSystem, {
        open: () => {
          MutableRef.set(app.free, free);

          return Effect.fail(writeRefused());
        },
      });

      const states = yield* opened(app, statesToEnd).pipe(Effect.provideService(FileSystem.FileSystem, failing));

      assertSome(failureTag(states), tag);
    });
  });

  it.effect('says that its folder cannot be used where it may not write there', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const app = yield* offeredApp;

      yield* fileSystem.chmod(app.folder, 0o500);
      const states = yield* opened(app, statesToEnd);

      yield* fileSystem.chmod(app.folder, 0o700);

      assertSome(failureTag(states), 'LibraryUnusable');
    });
  });

  it.effect('shows a crash as a failure, so that nobody waits for an attempt that has ended', () => {
    return Effect.gen(function* () {
      const app = yield* offeredApp;

      const crash = SourceFault.make({
        message: 'the client crashed',
      });

      const crashing = HttpClient.make(() => {
        return Effect.die(crash);
      });

      const states = yield* opened(app, statesToEnd).pipe(Effect.provideService(HttpClient.HttpClient, crashing));

      assertSome(
        failureOf(states),
        LibraryUnusable.make({
          cause: crash,
        }),
      );
    });
  });
});
