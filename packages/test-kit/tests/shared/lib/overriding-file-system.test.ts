import { assert, describe, it } from '@effect/vitest';
import { Effect, FileSystem, Function, PlatformError, Stream } from 'effect';

import { failingFileSystem } from '#src/shared/lib/failing-file-system.ts';
import { overridingFileSystem } from '#src/shared/lib/overriding-file-system.ts';

/**
 * A platform error of the given reason, as a method of the file system fails with it.
 */
const denied = (method: string) => {
  return PlatformError.systemError({
    _tag: 'PermissionDenied',
    method,
    module: 'FileSystem',
  });
};

/**
 * The failure of the call on the file system, which the test expects.
 */
const failureOf = <Success>(call: Effect.Effect<Success, PlatformError.PlatformError>) => {
  return Effect.flip(call);
};

describe('Overriding a file system', () => {
  describe('rebuilds the derived method that reads the core method it overrides', () => {
    it.effect('exists, over access', () => {
      return Effect.gen(function* () {
        const fileSystem = overridingFileSystem(FileSystem.makeNoop({}), {
          access: () => {
            return Effect.fail(denied('access'));
          },
        });

        const failure = yield* failureOf(fileSystem.exists('/any'));

        assert.strictEqual(failure.reason._tag, 'PermissionDenied');
        assert.strictEqual(failure.reason.method, 'access');
      });
    });

    it.effect('readFileString, over readFile', () => {
      return Effect.gen(function* () {
        const fileSystem = overridingFileSystem(FileSystem.makeNoop({}), {
          readFile: () => {
            return Effect.fail(denied('readFile'));
          },
        });

        const failure = yield* failureOf(fileSystem.readFileString('/any'));

        assert.strictEqual(failure.reason.method, 'readFile');
      });
    });

    it.effect('writeFileString, over writeFile', () => {
      return Effect.gen(function* () {
        const fileSystem = overridingFileSystem(FileSystem.makeNoop({}), {
          writeFile: () => {
            return Effect.fail(denied('writeFile'));
          },
        });

        const failure = yield* failureOf(fileSystem.writeFileString('/any', 'text'));

        assert.strictEqual(failure.reason.method, 'writeFile');
      });
    });

    it.effect('stream and sink, over open', () => {
      return Effect.gen(function* () {
        const fileSystem = overridingFileSystem(FileSystem.makeNoop({}), {
          open: () => {
            return Effect.fail(denied('open'));
          },
        });

        const reading = yield* failureOf(Stream.runDrain(fileSystem.stream('/any')));
        const writing = yield* failureOf(Stream.run(Stream.make(new Uint8Array()), fileSystem.sink('/any')));

        assert.strictEqual(reading.reason.method, 'open');
        assert.strictEqual(writing.reason.method, 'open');
      });
    });

    it.effect('glob, over readDirectoryEntries', () => {
      return Effect.gen(function* () {
        const fileSystem = overridingFileSystem(FileSystem.makeNoop({}), {
          readDirectoryEntries: () => {
            return Effect.fail(denied('readDirectoryEntries'));
          },
        });

        const failure = yield* failureOf(
          fileSystem.glob('**', {
            root: '/any',
          }),
        );

        assert.strictEqual(failure.reason.method, 'readDirectoryEntries');
      });
    });
  });

  describe("keeps the wrapped file system's own members", () => {
    it.effect('a derived method of its own that no overridden core method feeds', () => {
      return Effect.gen(function* () {
        const wrapped = failingFileSystem('readFileString');

        const fileSystem = overridingFileSystem(wrapped, {
          access: () => {
            return Effect.fail(denied('access'));
          },
        });

        const failure = yield* failureOf(fileSystem.readFileString('/any'));

        assert.strictEqual(failure.reason._tag, 'NotFound');
        assert.strictEqual(failure.reason.method, 'readFileString');
      });
    });

    it.effect('a core method the overrides leave out', () => {
      return Effect.gen(function* () {
        const wrapped = failingFileSystem('readFile', 'PermissionDenied');

        const fileSystem = overridingFileSystem(wrapped, {
          access: Function.constant(Effect.void),
        });

        const failure = yield* failureOf(fileSystem.readFile('/any'));
        const exists = yield* fileSystem.exists('/any');

        assert.strictEqual(failure.reason.method, 'readFile');
        assert.isTrue(exists);
      });
    });
  });
});
