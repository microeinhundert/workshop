import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, DateTime, Duration, Effect, FileSystem, Path, Ref, String, Tuple } from 'effect';
import { TestClock } from 'effect/testing';

import { ffmpegBrowsersFolder } from '#src/features/browser/api/ffmpeg-build.ts';
import { removeStale } from '#src/features/browser/api/stale-links.ts';
import { fakePlaywright } from '#tests/helpers/fake-playwright.ts';

/**
 * Sets the clock of the test to a fixed time and returns it.
 */
const fixNow = Effect.gen(function* () {
  yield* TestClock.setTime(Duration.days(20_000).pipe(Duration.toMillis));

  return yield* DateTime.now;
});

/**
 * Runs `effect` with a file system that removes `target` once, just before the first `operation` on it: the race of a
 * concurrent run or sweep that removed the entry between this sweep's listing and its check.
 */
const withVanishing = Effect.fnUntraced(function* <Value, Failure, Requirements>(operation: 'lstat' | 'readDirectory' | 'remove', target: string, effect: Effect.Effect<Value, Failure, Requirements>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const done = yield* Ref.make(false);

  /**
   * Removes `path` before the `when` operation on it, when it is the target and nothing removed it yet.
   */
  const vanishBefore = Effect.fnUntraced(function* (when: typeof operation, path: string) {
    if (when !== operation || path !== target || (yield* Ref.getAndSet(done, true))) {
      return;
    }

    yield* fileSystem.remove(path, {
      force: true,
      recursive: true,
    });
  });

  const vanishing = FileSystem.FileSystem.of({
    ...fileSystem,
    lstat: (path) => {
      return Effect.andThen(vanishBefore('lstat', path), fileSystem.lstat(path));
    },
    readDirectory: (path, options) => {
      return Effect.andThen(vanishBefore('readDirectory', path), fileSystem.readDirectory(path, options));
    },
    remove: (path, options) => {
      return Effect.andThen(vanishBefore('remove', path), fileSystem.remove(path, options));
    },
  });

  return yield* Effect.provideService(effect, FileSystem.FileSystem, vanishing);
});

layer(NodeServices.layer)('Stale links of the synthesized browsers folder', (it) => {
  it.effect('removes the links of entries the real folder no longer holds, and nothing else', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('older');
      const real = path.dirname(playwright.location);

      const folder = yield* playwright.provide(ffmpegBrowsersFolder);

      yield* fileSystem.makeDirectory(path.join(folder, 'kept'));
      yield* fileSystem.writeFileString(path.join(folder, 'kept', 'mine'), 'mine');
      yield* fileSystem.writeFileString(path.join(folder, 'note'), 'mine');
      yield* fileSystem.remove(path.join(real, 'chromium-1243'), {
        recursive: true,
      });

      yield* playwright.provide(ffmpegBrowsersFolder);

      const entries = yield* fileSystem.readDirectory(folder);
      const kept = yield* fileSystem.readFileString(path.join(folder, 'kept', 'mine'));
      const note = yield* fileSystem.readFileString(path.join(folder, 'note'));

      assert.deepStrictEqual(Array.sort(entries, String.Order), ['ffmpeg-1011', 'ffmpeg-1013', 'kept', 'note']);
      assert.strictEqual(kept, 'mine');
      assert.strictEqual(note, 'mine');
    });
  });

  it.effect('removes a link whose entry is gone without touching what it pointed at', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('older');

      const elsewhere = yield* temporaryDirectory({
        'precious.txt': 'mine',
      });

      const folder = yield* playwright.provide(ffmpegBrowsersFolder);

      yield* fileSystem.symlink(elsewhere, path.join(folder, 'chromium-1000'));
      yield* playwright.provide(ffmpegBrowsersFolder);

      const entries = yield* fileSystem.readDirectory(folder);
      const precious = yield* fileSystem.readFileString(path.join(elsewhere, 'precious.txt'));

      assert.deepStrictEqual(Array.sort(entries, String.Order), ['chromium-1243', 'ffmpeg-1011', 'ffmpeg-1013']);
      assert.strictEqual(precious, 'mine');
    });
  });

  it.effect('removes a .link- folder no run holds (older than five minutes, holding only a link), and keeps the others', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('older');
      const now = yield* fixNow;

      const old = now.pipe(
        DateTime.subtract({
          minutes: 60,
        }),
        DateTime.toDateUtc,
      );

      const recent = now.pipe(
        DateTime.subtract({
          minutes: 1,
        }),
        DateTime.toDateUtc,
      );

      const folder = yield* playwright.provide(ffmpegBrowsersFolder);
      const abandoned = path.join(folder, '.link-abandoned');
      const fresh = path.join(folder, '.link-fresh');
      const withFile = path.join(folder, '.link-with-file');

      yield* Effect.forEach(
        [abandoned, fresh, withFile],
        (scratch) => {
          return fileSystem.makeDirectory(scratch);
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      yield* fileSystem.symlink(playwright.location, path.join(abandoned, 'ffmpeg-1013'));
      yield* fileSystem.symlink(playwright.location, path.join(fresh, 'ffmpeg-1013'));
      yield* fileSystem.writeFileString(path.join(withFile, 'mine'), 'mine');
      yield* fileSystem.utimes(abandoned, old, old);
      yield* fileSystem.utimes(fresh, recent, recent);
      yield* fileSystem.utimes(withFile, old, old);

      yield* playwright.provide(ffmpegBrowsersFolder);

      const entries = yield* fileSystem.readDirectory(folder);
      const mine = yield* fileSystem.readFileString(path.join(withFile, 'mine'));

      assert.deepStrictEqual(Array.sort(entries, String.Order), ['.link-fresh', '.link-with-file', 'chromium-1243', 'ffmpeg-1011', 'ffmpeg-1013']);
      assert.strictEqual(mine, 'mine');
    });
  });

  it.effect('survives two sweeps running at once over leftover links and abandoned .link- folders', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('older');
      const now = yield* fixNow;

      const old = now.pipe(
        DateTime.subtract({
          minutes: 60,
        }),
        DateTime.toDateUtc,
      );

      const folder = yield* playwright.provide(ffmpegBrowsersFolder);

      yield* Effect.forEach(
        Array.range(0, 19),
        (index) => {
          return Effect.gen(function* () {
            const scratch = path.join(folder, `.link-abandoned-${index}`);

            yield* fileSystem.makeDirectory(scratch);
            yield* fileSystem.symlink(playwright.location, path.join(scratch, 'ffmpeg-1013'));
            yield* fileSystem.utimes(scratch, old, old);
            yield* fileSystem.symlink(playwright.location, path.join(folder, `chromium-${index}`));
          });
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      yield* Effect.all([playwright.provide(ffmpegBrowsersFolder), playwright.provide(ffmpegBrowsersFolder)], {
        concurrency: 2,
      });

      const entries = yield* fileSystem.readDirectory(folder);

      assert.deepStrictEqual(Array.sort(entries, String.Order), ['chromium-1243', 'ffmpeg-1011', 'ffmpeg-1013']);
    });
  });

  const vanishing: readonly (readonly [string, 'lstat' | 'readDirectory' | 'remove', string])[] = [
    Tuple.make('the link before its removal', 'remove', 'stale'),
    Tuple.make('an abandoned folder before its age check', 'lstat', '.link-gone'),
    Tuple.make('an abandoned folder before its listing', 'readDirectory', '.link-gone'),
    Tuple.make('an entry of an abandoned folder before its check', 'lstat', '.link-gone/ffmpeg-1013'),
    Tuple.make('an abandoned folder before its removal', 'remove', '.link-gone'),
  ];

  Array.forEach(vanishing, ([title, operation, vanished]) => {
    it.effect(`a sweep goes on when ${title} was removed by another run`, () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const now = yield* fixNow;

        const old = now.pipe(
          DateTime.subtract({
            minutes: 60,
          }),
          DateTime.toDateUtc,
        );

        const folder = yield* temporaryDirectory({});
        const scratch = path.join(folder, '.link-gone');

        yield* fileSystem.makeDirectory(scratch);
        yield* fileSystem.symlink(folder, path.join(scratch, 'ffmpeg-1013'));
        yield* fileSystem.utimes(scratch, old, old);
        yield* fileSystem.symlink(folder, path.join(folder, 'stale'));

        yield* withVanishing(operation, path.join(folder, vanished), removeStale(folder, ['ffmpeg-1013']));

        const entries = yield* fileSystem.readDirectory(folder);

        assert.deepStrictEqual(entries, []);
      });
    });
  });
});
