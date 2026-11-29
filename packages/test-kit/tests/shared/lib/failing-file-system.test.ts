import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Fiber, FileSystem, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { dyingFileSystem, failingFileSystem, hangingFileSystem } from '#src/shared/lib/failing-file-system.ts';

/**
 * Lists a directory through whatever file system the program is given.
 */
const listing = Effect.flatMap(FileSystem.FileSystem, (fileSystem) => {
  return fileSystem.readDirectory('/any');
});

describe('Failing file system', () => {
  it.effect('fails the chosen method with a platform error of the given reason', () => {
    return Effect.gen(function* () {
      const failure = yield* listing.pipe(Effect.provideService(FileSystem.FileSystem, failingFileSystem('readDirectory', 'PermissionDenied')), Effect.flip);

      assert.strictEqual(failure.reason._tag, 'PermissionDenied');
    });
  });

  it.effect('fails the chosen method as not found by default', () => {
    return Effect.gen(function* () {
      const failure = yield* listing.pipe(Effect.provideService(FileSystem.FileSystem, failingFileSystem('readDirectory')), Effect.flip);

      assert.strictEqual(failure.reason._tag, 'NotFound');
      assert.strictEqual(failure.reason.method, 'readDirectory');
    });
  });

  it.effect('makes the chosen method die with the given defect', () => {
    return Effect.gen(function* () {
      const defect = yield* listing.pipe(Effect.provideService(FileSystem.FileSystem, dyingFileSystem('readDirectory', 'crashed')), Effect.catchDefect(Effect.succeed));

      assert.strictEqual(defect, 'crashed');
    });
  });

  it.effect('keeps the chosen method from finishing', () => {
    return Effect.gen(function* () {
      const attempt = yield* listing.pipe(Effect.provideService(FileSystem.FileSystem, hangingFileSystem('readDirectory')), Effect.timeoutOption(Duration.hours(1)), Effect.forkScoped);

      yield* TestClock.adjust(Duration.hours(1));

      const outcome = yield* Fiber.join(attempt);

      assert.isTrue(Option.isNone(outcome));
    });
  });
});
