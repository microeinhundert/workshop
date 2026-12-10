import { assert, layer } from '@effect/vitest';
import { Clock, Duration, Effect, Fiber, FileSystem, Option, Path, Ref } from 'effect';

import { deadPid, heldLock } from '#tests/helpers/build-lock-files.ts';
import { ENSURE_BUILT_SERVICES, stagedPackage } from '#tests/helpers/staged-package.ts';
import { HeldLockCheck, LOCK_FOLDER, OWNER_FILE, ownPid } from '#tooling/pack/build-lock-owner.ts';
import { STALE_LOCK_AGE } from '#tooling/pack/build-lock.ts';
import { ensureBuilt } from '#tooling/pack/ensure-built.ts';

layer(ENSURE_BUILT_SERVICES, {
  excludeTestServices: true,
})('Ensuring the bundle is built under the build lock', (it) => {
  it.effect('builds once when two runners start at once, and leaves a current bundle and no lock', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { build, builds, root } = yield* stagedPackage;

      const runs = yield* Effect.all([ensureBuilt(root, ['src'], build), ensureBuilt(root, ['src'], build)], {
        concurrency: 'unbounded',
      });

      const count = yield* Ref.get(builds);
      const siblings = yield* fileSystem.readDirectory(root);
      const again = yield* ensureBuilt(root, ['src'], build);

      assert.sameMembers(runs, [true, false]);
      assert.strictEqual(count, 1);
      assert.notInclude(siblings, LOCK_FOLDER);
      assert.isFalse(again);
    });
  });

  it.effect('releases the lock when the build fails', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { root } = yield* stagedPackage;

      const failure = yield* Effect.flip(ensureBuilt(root, ['src'], Effect.fail('the build failed')));
      const siblings = yield* fileSystem.readDirectory(root);

      assert.strictEqual(failure, 'the build failed');
      assert.notInclude(siblings, LOCK_FOLDER);
    });
  });

  it.effect('takes over a lock with no readable record older than the longest build', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { build, builds, root } = yield* stagedPackage;
      const lock = path.join(root, LOCK_FOLDER);
      const now = yield* Clock.currentTimeMillis;
      const old = now / 1000 - Duration.toSeconds(STALE_LOCK_AGE) - Duration.toSeconds(Duration.minutes(1));

      yield* fileSystem.makeDirectory(lock);
      yield* fileSystem.writeFileString(path.join(lock, OWNER_FILE), 'not a record');
      yield* fileSystem.utimes(lock, old, old);

      const built = yield* ensureBuilt(root, ['src'], build);
      const count = yield* Ref.get(builds);
      const siblings = yield* fileSystem.readDirectory(root);

      assert.isTrue(built);
      assert.strictEqual(count, 1);
      assert.notInclude(siblings, LOCK_FOLDER);
    });
  });

  it.effect(
    'takes a lock at once whose owner process is gone, however young it is',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const { build, builds, root } = yield* stagedPackage;

        const gone = yield* deadPid;

        yield* heldLock(root, gone, 'left-by-a-killed-run');

        const built = yield* ensureBuilt(root, ['src'], build);
        const count = yield* Ref.get(builds);
        const siblings = yield* fileSystem.readDirectory(root);

        assert.isTrue(built);
        assert.strictEqual(count, 1);
        assert.notInclude(siblings, LOCK_FOLDER);
      });
    },
    5000,
  );

  it.effect(
    'is interrupted promptly while it waits on a lock another run holds, and leaves that lock in place',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const { build, builds, root } = yield* stagedPackage;
        const live = yield* ownPid();
        const lock = yield* heldLock(root, live, 'another-runner');

        const waiting = yield* Effect.forkChild(ensureBuilt(root, ['src'], build));

        yield* Effect.sleep(Duration.millis(300));
        yield* Fiber.interrupt(waiting).pipe(Effect.timeout(Duration.seconds(3)));

        const count = yield* Ref.get(builds);
        const owner = yield* fileSystem.readFileString(path.join(lock, OWNER_FILE));

        assert.strictEqual(count, 0);
        assert.include(owner, 'another-runner');
      });
    },
    5000,
  );

  it.effect('gives the build the check that its lock is still its own, which fails once the lock is gone', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { root } = yield* stagedPackage;
      const seen = yield* Ref.make(Option.none<string>());

      yield* ensureBuilt(
        root,
        ['src'],
        Effect.gen(function* () {
          const heldLockCheck = yield* HeldLockCheck;
          yield* heldLockCheck;

          yield* fileSystem.remove(path.join(root, LOCK_FOLDER), {
            recursive: true,
          });

          const afterLoss = yield* heldLockCheck.pipe(Effect.flip, Effect.orDie);

          yield* Ref.set(seen, Option.some(afterLoss._tag));
        }),
      );

      const failure = yield* Ref.get(seen);

      assert.deepStrictEqual(failure, Option.some('PackFailed'));
    });
  });
});
