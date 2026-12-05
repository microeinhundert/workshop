import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, DateTime, Duration, Effect, FileSystem, Path, String } from 'effect';
import { TestClock } from 'effect/testing';

import { requireFfmpegBuild } from '#src/features/browser/api/ffmpeg-build.ts';
import { fakePlaywright } from '#tests/helpers/fake-playwright.ts';

/**
 * Sets the clock of the test to a fixed time and returns it.
 */
const fixNow = Effect.gen(function* () {
  yield* TestClock.setTime(Duration.days(20_000).pipe(Duration.toMillis));

  return yield* DateTime.now;
});

layer(NodeServices.layer)('Stale links of the synthesized browsers folder', (it) => {
  it.effect('removes the links of entries the real folder no longer holds, and nothing else', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const playwright = yield* fakePlaywright('older');
      const real = path.dirname(playwright.location);

      const folder = yield* playwright.provide(requireFfmpegBuild);

      yield* fileSystem.makeDirectory(path.join(folder, 'kept'));
      yield* fileSystem.writeFileString(path.join(folder, 'kept', 'mine'), 'mine');
      yield* fileSystem.writeFileString(path.join(folder, 'note'), 'mine');
      yield* fileSystem.remove(path.join(real, 'chromium-1243'), {
        recursive: true,
      });

      yield* playwright.provide(requireFfmpegBuild);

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

      const folder = yield* playwright.provide(requireFfmpegBuild);

      yield* fileSystem.symlink(elsewhere, path.join(folder, 'chromium-1000'));
      yield* playwright.provide(requireFfmpegBuild);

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

      const folder = yield* playwright.provide(requireFfmpegBuild);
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

      yield* playwright.provide(requireFfmpegBuild);

      const entries = yield* fileSystem.readDirectory(folder);
      const mine = yield* fileSystem.readFileString(path.join(withFile, 'mine'));

      assert.deepStrictEqual(Array.sort(entries, String.Order), ['.link-fresh', '.link-with-file', 'chromium-1243', 'ffmpeg-1011', 'ffmpeg-1013']);
      assert.strictEqual(mine, 'mine');
    });
  });
});
