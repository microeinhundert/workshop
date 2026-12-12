import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, FileSystem, Path, String } from 'effect';
import { TestClock } from 'effect/testing';

import { RETIRED_CHUNKS_SUFFIX } from '#src/app/bundle-resolution.ts';
import { buildKitInStaging, RETIREMENT } from '#tooling/pack/staged-build.ts';

/**
 * The text of a file below a folder.
 */
const textOf = Effect.fn('textOf')(function* (folder: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(folder, file));
});

/**
 * Writes a file below a folder.
 */
const writeTo = Effect.fn('writeTo')(function* (folder: string, file: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.writeFileString(path.join(folder, file), text);
});

// The staging, the lock check and the swap are the shared build's (`@microeinhundert/bundle-freshness`, tested there):
// these tests cover the retirement of chunks that the kit adds before the swap.
layer(NodeServices.layer)('A staged build of the kit', (it) => {
  it.effect('leaves the previous build whole while it runs, then replaces it with the new one and retires the chunks the new one lacks beside it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist/cli.mjs': 'previous',
        'dist/old-chunk.mjs': 'previous',
      });

      const target = path.join(root, 'dist');

      yield* buildKitInStaging(target, (staging) => {
        return Effect.gen(function* () {
          yield* writeTo(staging, 'cli.mjs', 'next');

          const during = yield* fileSystem.readDirectory(target);
          const bin = yield* textOf(target, 'cli.mjs');

          assert.sameMembers(during, ['cli.mjs', 'old-chunk.mjs']);
          assert.strictEqual(bin, 'previous');
        });
      });

      const bin = yield* textOf(target, 'cli.mjs');
      const siblings = yield* fileSystem.readDirectory(root);
      const files = yield* fileSystem.readDirectory(target);
      const retired = yield* fileSystem.readDirectory(String.concat(target, RETIRED_CHUNKS_SUFFIX));
      const chunk = yield* textOf(String.concat(target, RETIRED_CHUNKS_SUFFIX), 'old-chunk.mjs');

      assert.strictEqual(bin, 'next');
      assert.sameMembers(siblings, ['dist', 'dist.retired']);
      assert.deepStrictEqual(files, ['cli.mjs']);
      assert.deepStrictEqual(retired, ['old-chunk.mjs']);
      assert.strictEqual(chunk, 'previous');
    });
  });

  it.effect(`keeps a retired chunk for ${Duration.format(RETIREMENT)} after its build was replaced, and removes it at the next build after that`, () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist/cli.mjs': 'first',
        'dist/first-chunk.mjs': 'first',
      });

      const target = path.join(root, 'dist');
      const retired = String.concat(target, RETIRED_CHUNKS_SUFFIX);

      yield* buildKitInStaging(target, (staging) => {
        return Effect.andThen(writeTo(staging, 'cli.mjs', 'second'), writeTo(staging, 'second-chunk.mjs', 'second'));
      });
      yield* TestClock.adjust(Duration.subtract(RETIREMENT, Duration.minutes(1)));
      yield* buildKitInStaging(target, (staging) => {
        return writeTo(staging, 'cli.mjs', 'third');
      });

      const withinRetirement = yield* fileSystem.readDirectory(retired);

      yield* TestClock.adjust(Duration.minutes(2));
      yield* buildKitInStaging(target, (staging) => {
        return writeTo(staging, 'cli.mjs', 'fourth');
      });

      const afterRetirement = yield* fileSystem.readDirectory(retired);

      assert.sameMembers(withinRetirement, ['first-chunk.mjs', 'second-chunk.mjs']);
      assert.deepStrictEqual(afterRetirement, ['second-chunk.mjs']);
    });
  });
});
