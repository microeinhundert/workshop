import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { HeldLockCheck } from '@microeinhundert/bundle-freshness/shared/lib/build-lock-owner.ts';
import { PackFailed } from '@microeinhundert/bundle-freshness/shared/model/pack-failures.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, FileSystem, Path, Ref, String } from 'effect';
import { TestClock } from 'effect/testing';

import { RETIRED_CHUNKS_SUFFIX } from '#src/app/bundle-resolution.ts';
import { buildInStaging, RETIREMENT } from '#tooling/pack/staged-build.ts';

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

  it.effect('leaves the previous build whole while it runs, then replaces it with the new one and retires the chunks the new one lacks beside it', () => {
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

      yield* buildInStaging(target, (staging) => {
        return Effect.andThen(writeTo(staging, 'cli.mjs', 'second'), writeTo(staging, 'second-chunk.mjs', 'second'));
      });
      yield* TestClock.adjust(Duration.subtract(RETIREMENT, Duration.minutes(1)));
      yield* buildInStaging(target, (staging) => {
        return writeTo(staging, 'cli.mjs', 'third');
      });

      const withinRetirement = yield* fileSystem.readDirectory(retired);

      yield* TestClock.adjust(Duration.minutes(2));
      yield* buildInStaging(target, (staging) => {
        return writeTo(staging, 'cli.mjs', 'fourth');
      });

      const afterRetirement = yield* fileSystem.readDirectory(retired);

      assert.sameMembers(withinRetirement, ['first-chunk.mjs', 'second-chunk.mjs']);
      assert.deepStrictEqual(afterRetirement, ['second-chunk.mjs']);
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
