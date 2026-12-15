import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, Ref } from 'effect';

import { HeldLockCheck } from '#src/shared/lib/build-lock-owner.ts';
import { buildInStaging } from '#src/shared/lib/staged-build.ts';
import { PackFailed } from '#src/shared/model/pack-failures.ts';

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

/**
 * The build of a staging folder that runs another build of the target inside it, and checks that the inner one staged
 * elsewhere and left this one's files.
 */
const nestedBuild = Effect.fn('nestedBuild')(function* (target: string, outer: string) {
  yield* writeTo(outer, 'cli.mjs', 'outer');

  const inner = yield* Ref.make(outer);

  yield* buildInStaging(target, (staging) => {
    return Effect.andThen(Ref.set(inner, staging), writeTo(staging, 'cli.mjs', 'inner'));
  });

  const kept = yield* textOf(outer, 'cli.mjs');
  const staged = yield* Ref.get(inner);

  assert.notStrictEqual(staged, outer);
  assert.strictEqual(kept, 'outer');
});

layer(NodeServices.layer)('A staged build', (it) => {
  it.effect('swaps nothing, and removes what it wrote, when the build no longer holds its lock', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist/cli.mjs': 'previous',
      });

      const target = path.join(root, 'dist');

      const failure = yield* buildInStaging(target, (staging) => {
        return writeTo(staging, 'cli.mjs', 'next');
      }).pipe(
        Effect.provideService(
          HeldLockCheck,
          PackFailed.make({
            message: 'the lock is gone',
          }),
        ),
        Effect.flip,
      );

      const kept = yield* textOf(target, 'cli.mjs');
      const siblings = yield* fileSystem.readDirectory(root);

      assert.strictEqual(failure.message, 'the lock is gone');
      assert.strictEqual(kept, 'previous');
      assert.deepStrictEqual(siblings, ['dist']);
    });
  });

  it.effect('swaps nothing, and removes what it wrote, when the step before the swap fails', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist/cli.mjs': 'previous',
      });

      const target = path.join(root, 'dist');

      const failure = yield* Effect.flip(
        buildInStaging(
          target,
          (staging) => {
            return writeTo(staging, 'cli.mjs', 'next');
          },
          {
            beforeSwap: () => {
              return PackFailed.make({
                message: 'the step before the swap failed',
              });
            },
          },
        ),
      );

      const kept = yield* textOf(target, 'cli.mjs');
      const siblings = yield* fileSystem.readDirectory(root);

      assert.strictEqual(failure.message, 'the step before the swap failed');
      assert.strictEqual(kept, 'previous');
      assert.deepStrictEqual(siblings, ['dist']);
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

  it.effect('stages each build in a folder of its own, so that a build that runs inside another removes nothing of it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist/cli.mjs': 'previous',
      });

      const target = path.join(root, 'dist');

      yield* buildInStaging(target, (outer) => {
        return nestedBuild(target, outer);
      });

      const bin = yield* textOf(target, 'cli.mjs');
      const siblings = yield* fileSystem.readDirectory(root);

      assert.strictEqual(bin, 'outer');
      assert.deepStrictEqual(siblings, ['dist']);
    });
  });

  it.effect('moves the previous build back when the new one cannot take its place', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist/cli.mjs': 'previous',
      });

      const target = path.join(root, 'dist');

      // A build that removes its own staging folder makes the second rename of the swap fail.
      const failure = yield* Effect.flip(
        buildInStaging(target, (staging) => {
          return fileSystem.remove(staging, {
            recursive: true,
          });
        }),
      );

      const bin = yield* textOf(target, 'cli.mjs');
      const siblings = yield* fileSystem.readDirectory(root);

      assert.strictEqual(failure._tag, 'PlatformError');
      assert.strictEqual(bin, 'previous');
      assert.deepStrictEqual(siblings, ['dist']);
    });
  });

  it.effect('leaves no target when there was none and the new build cannot take its place', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const target = path.join(root, 'dist');

      const failure = yield* Effect.flip(
        buildInStaging(target, (staging) => {
          return fileSystem.remove(staging, {
            recursive: true,
          });
        }),
      );

      const siblings = yield* fileSystem.readDirectory(root);

      // The failure is the new build's rename: with no previous build there is nothing to move back.
      assert.strictEqual(failure._tag, 'PlatformError');
      assert.notInclude(failure.message, '.previous');
      assert.deepStrictEqual(siblings, []);
    });
  });

  it.effect('leaves no staging folder behind when the swap fails', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist/cli.mjs': 'previous',
      });

      const target = path.join(root, 'dist');
      const planted = yield* Ref.make('');

      // A non-empty folder where the previous build would move to makes the first rename of the swap fail.
      const failure = yield* Effect.flip(
        buildInStaging(target, (staging) => {
          return Effect.gen(function* () {
            yield* writeTo(staging, 'cli.mjs', 'next');
            yield* fileSystem.makeDirectory(`${staging}.previous`);
            yield* writeTo(`${staging}.previous`, 'keep', 'x');
            yield* Ref.set(planted, path.basename(`${staging}.previous`));
          });
        }),
      );

      const siblings = yield* fileSystem.readDirectory(root);
      const plantedName = yield* Ref.get(planted);

      assert.strictEqual(failure._tag, 'PlatformError');

      const left = Array.filter(siblings, (name) => {
        return name !== plantedName;
      });

      assert.deepStrictEqual(left, ['dist']);
    });
  });
});
