import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, FileSystem, Function, Option, Path, pipe, PlatformError, Record, Ref, String } from 'effect';
import { TestClock } from 'effect/testing';

import { TEMPORARY_PREFIX, writeFileAtomic } from '#src/shared/lib/atomic-write.ts';

/**
 * The moment the writes run at: 2026-06-01T00:00:00Z, in epoch milliseconds.
 */
const NOW = 1_780_272_000_000;

/**
 * A temporary folder that holds the given files (name to text), removed when the scope closes.
 */
const temporaryDirectory = Effect.fnUntraced(function* (files: { readonly [key: string]: string }) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fileSystem.makeTempDirectoryScoped();

  yield* Effect.forEach(
    Record.toEntries(files),
    ([name, text]) => {
      return fileSystem.writeFileString(path.join(root, name), text);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return root;
});

/**
 * A file system that notes the path every rename moves away, in the given list.
 */
const notingRenames = (fileSystem: FileSystem.FileSystem, renamed: Ref.Ref<readonly string[]>): FileSystem.FileSystem => {
  return FileSystem.FileSystem.of({
    ...fileSystem,
    rename: (from, to) => {
      return Effect.andThen(
        Ref.update(renamed, (noted) => {
          return [...noted, from];
        }),
        fileSystem.rename(from, to),
      );
    },
  });
};

/**
 * A file system whose every rename fails, as one does where the file's place cannot be written.
 */
const unrenamable = (fileSystem: FileSystem.FileSystem): FileSystem.FileSystem => {
  return FileSystem.FileSystem.of({
    ...fileSystem,
    rename: () => {
      return Effect.fail(
        PlatformError.systemError({
          _tag: 'PermissionDenied',
          method: 'rename',
          module: 'FileSystem',
        }),
      );
    },
  });
};

/**
 * A file system whose every `writeFileString` writes its text and then fails, as
 * a disk does that fills up while the file is written: the file exists by then.
 */
const failingAfterWriting = (fileSystem: FileSystem.FileSystem): FileSystem.FileSystem => {
  return FileSystem.FileSystem.of({
    ...fileSystem,
    writeFileString: (file, text, options) => {
      return Effect.andThen(
        fileSystem.writeFileString(file, text, options),
        Effect.fail(
          PlatformError.systemError({
            _tag: 'Unknown',
            method: 'writeFileString',
            module: 'FileSystem',
          }),
        ),
      );
    },
  });
};

layer(NodeServices.layer)('Atomic write', (it) => {
  it.effect("writes through one temporary file in the file's folder that carries the prefix and the file's name", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const renamed = yield* Ref.make<readonly string[]>([]);

      const root = yield* temporaryDirectory({
        'record.json': 'old',
      });

      yield* writeFileAtomic(path.join(root, 'record.json'), 'new').pipe(Effect.provideService(FileSystem.FileSystem, notingRenames(fileSystem, renamed)));
      const noted = yield* Ref.get(renamed);
      const temporary = Option.getOrElse(Array.head(noted), Function.constant(''));
      const left = yield* fileSystem.readDirectory(root);
      const text = yield* fileSystem.readFileString(path.join(root, 'record.json'));

      assert.strictEqual(path.dirname(temporary), root);
      assert.isTrue(pipe(path.basename(temporary), String.startsWith(`${TEMPORARY_PREFIX}record.json.`)));
      assert.deepStrictEqual(left, ['record.json']);
      assert.strictEqual(text, 'new');
    });
  });

  it.effect('leaves the file as it was and no temporary file behind when the rename fails', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'record.json': 'old',
      });

      const failure = yield* writeFileAtomic(path.join(root, 'record.json'), 'new').pipe(Effect.provideService(FileSystem.FileSystem, unrenamable(fileSystem)), Effect.flip);
      const left = yield* fileSystem.readDirectory(root);
      const text = yield* fileSystem.readFileString(path.join(root, 'record.json'));

      assert.strictEqual(failure.reason._tag, 'PermissionDenied');
      assert.deepStrictEqual(left, ['record.json']);
      assert.strictEqual(text, 'old');
    });
  });

  it.effect('leaves the file as it was and no temporary file behind when a write fails after it created the file', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'record.json': 'old',
      });

      const failure = yield* writeFileAtomic(path.join(root, 'record.json'), 'new').pipe(Effect.provideService(FileSystem.FileSystem, failingAfterWriting(fileSystem)), Effect.flip);
      const left = yield* fileSystem.readDirectory(root);
      const text = yield* fileSystem.readFileString(path.join(root, 'record.json'));

      assert.strictEqual(failure.reason._tag, 'Unknown');
      assert.deepStrictEqual(left, ['record.json']);
      assert.strictEqual(text, 'old');
    });
  });

  it.effect('writes bytes as they are', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory({});
      const file = path.join(root, 'picture.webp');
      const bytes = Uint8Array.of(0, 255, 128);

      yield* writeFileAtomic(file, bytes);
      const written = yield* fileSystem.readFile(file);

      assert.deepStrictEqual(Array.fromIterable(written), [0, 255, 128]);
    });
  });

  it.effect('removes a temporary file a killed write left in the folder over an hour ago, and keeps a newer one and every other file', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const recently = Duration.toSeconds(Duration.millis(NOW));
      const longAgo = recently - Duration.toSeconds(Duration.hours(2));

      const root = yield* temporaryDirectory({
        [`${TEMPORARY_PREFIX}other.json.left`]: 'cut',
        [`${TEMPORARY_PREFIX}record.json.going`]: 'being written',
        'old-notes.txt': 'kept',
      });

      yield* fileSystem.utimes(path.join(root, `${TEMPORARY_PREFIX}other.json.left`), longAgo, longAgo);
      yield* fileSystem.utimes(path.join(root, `${TEMPORARY_PREFIX}record.json.going`), recently, recently);
      yield* fileSystem.utimes(path.join(root, 'old-notes.txt'), longAgo, longAgo);
      yield* TestClock.setTime(NOW);

      yield* writeFileAtomic(path.join(root, 'record.json'), 'new');
      const left = yield* fileSystem.readDirectory(root);

      assert.deepStrictEqual(Array.sort(left, String.Order), [`${TEMPORARY_PREFIX}record.json.going`, 'old-notes.txt', 'record.json']);
    });
  });
});
