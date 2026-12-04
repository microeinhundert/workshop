import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path } from 'effect';

import { PackFailed } from '#tooling/pack/pack-failures.ts';
import { buildInStaging } from '#tooling/pack/staged-build.ts';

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

layer(NodeServices.layer)('A staged build', (it) => {
  it.effect('leaves the previous build whole while it runs, then replaces it with the new one', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist/cli.mjs': 'previous',
        'dist/old-chunk.mjs': 'previous',
      });

      const target = path.join(root, 'dist');

      yield* buildInStaging(target, (staging) => {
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

      assert.strictEqual(bin, 'next');
      assert.deepStrictEqual(siblings, ['dist']);
      assert.deepStrictEqual(files, ['cli.mjs']);
    });
  });

  it.effect('builds the target where there was none', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const target = path.join(root, 'dist');

      yield* buildInStaging(target, (staging) => {
        return writeTo(staging, 'cli.mjs', 'first');
      });

      const bin = yield* textOf(target, 'cli.mjs');
      const siblings = yield* fileSystem.readDirectory(root);

      assert.strictEqual(bin, 'first');
      assert.deepStrictEqual(siblings, ['dist']);
    });
  });

  it.effect('keeps the previous build and removes what it wrote when the build fails', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist/cli.mjs': 'previous',
      });

      const target = path.join(root, 'dist');

      const failure = yield* Effect.flip(
        buildInStaging(target, (staging) => {
          return Effect.andThen(
            writeTo(staging, 'cli.mjs', 'half'),
            PackFailed.make({
              message: 'vp pack exited 1',
            }),
          );
        }),
      );

      const bin = yield* textOf(target, 'cli.mjs');
      const siblings = yield* fileSystem.readDirectory(root);

      assert.strictEqual(failure._tag, 'PackFailed');
      assert.strictEqual(bin, 'previous');
      assert.deepStrictEqual(siblings, ['dist']);
    });
  });

  it.effect('clears what an interrupted earlier build left beside the target', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist.next/stale.mjs': 'stale',
        'dist.previous/cli.mjs': 'older',
        'dist/cli.mjs': 'previous',
      });

      const target = path.join(root, 'dist');

      yield* buildInStaging(target, (staging) => {
        return writeTo(staging, 'cli.mjs', 'next');
      });

      const siblings = yield* fileSystem.readDirectory(root);
      const files = yield* fileSystem.readDirectory(target);

      assert.deepStrictEqual(siblings, ['dist']);
      assert.deepStrictEqual(files, ['cli.mjs']);
    });
  });
});
