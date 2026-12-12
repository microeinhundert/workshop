import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, Exit, Fiber, FileSystem, Option, Path, Predicate, Ref, String, Tuple } from 'effect';

import { HeldLockCheck, HeldLockToken, LOCK_FOLDER, LOCK_TOKEN_VARIABLE, OWNER_FILE, ownPid, readOwner } from '#src/shared/lib/build-lock-owner.ts';
import { buildLock, underBuildLock } from '#src/shared/lib/build-lock.ts';
import { buildLockServices, countingSwap, deadPid, heldLock } from '#tests/helpers/build-lock-files.ts';
import { withEnvironment } from '#tests/helpers/environment.ts';
import { ensureStaged } from '#tests/helpers/staged-package.ts';

/**
 * The runs that find the same stale lock at once.
 */
const RUNS = 6;

// A live clock, since the runners wait for one another on it.
layer(buildLockServices, {
  excludeTestServices: true,
})('The build lock', (it) => {
  it.effect('takes over a lock whose owner is gone, and leaves one whose owner lives', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const gone = yield* deadPid;
      const lock = yield* heldLock(root, gone, 'left-by-a-killed-run');
      const live = yield* ownPid();

      yield* Effect.scoped(
        Effect.gen(function* () {
          const token = yield* buildLock(root);
          const owner = yield* readOwner(lock);

          assert.deepStrictEqual(
            Option.map(owner, ({ token: held }) => {
              return held;
            }),
            Option.some(token),
          );
        }),
      );

      const siblings = yield* fileSystem.readDirectory(root);

      assert.deepStrictEqual(siblings, []);

      // A lock of a live run is never moved.
      yield* heldLock(root, live, 'live-run');
      const waiting = buildLock(root).pipe(Effect.scoped);
      const fiber = yield* Effect.forkChild(waiting);

      yield* Effect.sleep(Duration.millis(400));

      // The run is still waiting: it neither took the lock nor gave up.
      const finished = yield* Fiber.await(fiber).pipe(Effect.timeoutOption(Duration.millis(10)));

      assert.isTrue(Option.isNone(finished));
      yield* Fiber.interrupt(fiber);

      const owner = yield* fileSystem.readFileString(path.join(root, LOCK_FOLDER, OWNER_FILE));

      assert.include(owner, 'live-run');
    });
  });

  it.effect('removes only its own lock on release: one another run holds by then stays', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const lock = path.join(root, LOCK_FOLDER);

      yield* Effect.scoped(
        Effect.gen(function* () {
          yield* buildLock(root);
          const next = yield* ownPid();

          // Another run took the lock over, as it would have after judging this one stale.
          yield* fileSystem.remove(lock, {
            recursive: true,
          });
          yield* heldLock(root, next, 'the-next-run');
        }),
      );

      const owner = yield* fileSystem.readFileString(path.join(lock, OWNER_FILE));

      assert.include(owner, 'the-next-run');
    });
  });

  it.effect('writes the owner record before the lock exists, so that a killed run leaves no lock without one', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const lock = path.join(root, LOCK_FOLDER);
      const existedAtWrite = yield* Ref.make<readonly boolean[]>([]);

      // `make` derives `writeFileString` from `writeFile`, so the record is seen where it is written.
      const watching = FileSystem.make({
        ...fileSystem,
        writeFile: Effect.fnUntraced(function* (file, data, options) {
          // The lock's record, not the guard's: that of the lock is written into a folder `dist.lock.new-…`.
          if (path.basename(file) === OWNER_FILE && String.startsWith(path.basename(path.dirname(file)), `${LOCK_FOLDER}.new-`)) {
            const existed = yield* fileSystem.exists(lock);

            yield* Ref.update(existedAtWrite, (seen) => {
              return [...seen, existed];
            });
          }

          yield* fileSystem.writeFile(file, data, options);
        }),
      });

      yield* Effect.scoped(buildLock(root)).pipe(Effect.provideService(FileSystem.FileSystem, watching));

      const seen = yield* Ref.get(existedAtWrite);

      assert.deepStrictEqual(seen, [false]);
    });
  });

  it.effect(
    'lets one run at a time swap when many find the same stale lock',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const root = yield* temporaryDirectory();
        const gone = yield* deadPid;

        yield* heldLock(root, gone, 'left-by-a-killed-run');

        const { most, swap } = yield* countingSwap();
        const run = Effect.scoped(Effect.andThen(buildLock(root), swap));

        yield* Effect.all(Array.replicate(run, RUNS), {
          concurrency: 'unbounded',
        });

        const seen = yield* Ref.get(most);
        const siblings = yield* fileSystem.readDirectory(root);

        assert.strictEqual(seen, 1);
        assert.deepStrictEqual(siblings, []);
      });
    },
    20_000,
  );

  it.effect(
    'swaps one build at a time when `ensureBuilt` and a direct build run at once',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory({
          'package.json': '{}\n',
          'src/app/cli.ts': 'export {};\n',
        });

        const { most, swap } = yield* countingSwap();

        yield* Effect.all([ensureStaged(root, swap), underBuildLock(root, swap)], {
          concurrency: 'unbounded',
        });

        const seen = yield* Ref.get(most);
        const fileSystem = yield* FileSystem.FileSystem;
        const siblings = yield* fileSystem.readDirectory(root);

        assert.strictEqual(seen, 1);
        assert.notInclude(siblings, LOCK_FOLDER);
      });
    },
    10_000,
  );

  it.effect(
    'lets the build that `ensureBuilt` started run without waiting on its parent’s lock',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory({
          'package.json': '{}\n',
          'src/app/cli.ts': 'export {};\n',
        });

        const ran = yield* Ref.make(false);

        /**
         * The nested build, which reads the token as the child process does: from its environment, with no token held
         * in the process.
         */
        const child = Effect.gen(function* () {
          const heldLockToken = yield* HeldLockToken;
          const token = Option.getOrThrow(heldLockToken);

          yield* underBuildLock(root, Ref.set(ran, true)).pipe(
            withEnvironment({
              [LOCK_TOKEN_VARIABLE]: token,
            }),
            Effect.provideService(HeldLockToken, Option.none()),
            Effect.timeout(Duration.seconds(2)),
          );
        });

        yield* ensureStaged(root, child);

        const didRun = yield* Ref.get(ran);

        assert.isTrue(didRun);
      });
    },
    10_000,
  );

  it.effect(
    'has the build it started take the lock over from its parent: the record then names the build’s own process',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory();
        const gone = yield* deadPid;
        const lock = yield* heldLock(root, gone, 'parents-token');
        const own = yield* ownPid();

        // The parent is killed: its process id in the record is gone, as the build starts.
        const owner = yield* underBuildLock(root, readOwner(lock)).pipe(
          withEnvironment({
            [LOCK_TOKEN_VARIABLE]: 'parents-token',
          }),
          Effect.timeout(Duration.seconds(5)),
        );

        const held = Option.map(owner, ({ pid, token }) => {
          return [pid, token];
        });

        assert.deepStrictEqual(held, Option.some([own, 'parents-token']));
      });
    },
    10_000,
  );

  it.effect(
    'trusts the token its parent passed down when the token held in the process is of another lock',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory();
        const ran = yield* Ref.make(false);
        const live = yield* ownPid();

        yield* heldLock(root, live, 'parents-token');

        // The process holds the lock of another package, and its parent this package's.
        yield* underBuildLock(root, Ref.set(ran, true)).pipe(
          withEnvironment({
            [LOCK_TOKEN_VARIABLE]: 'parents-token',
          }),
          Effect.provideService(HeldLockToken, Option.some('another-locks-token')),
          Effect.timeout(Duration.seconds(2)),
        );

        const didRun = yield* Ref.get(ran);

        assert.isTrue(didRun);
      });
    },
    10_000,
  );

  it.effect(
    'fails the swap of a build whose lock is gone, and passes it while the lock is its own',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* temporaryDirectory();

        const checked = yield* underBuildLock(
          root,
          Effect.gen(function* () {
            const heldLockCheck = yield* HeldLockCheck;
            const whileHeld = yield* Effect.exit(heldLockCheck);

            yield* fileSystem.remove(path.join(root, LOCK_FOLDER), {
              recursive: true,
            });

            const afterLoss = yield* Effect.flip(heldLockCheck);

            return Tuple.make(whileHeld, afterLoss);
          }),
        );

        assert.isTrue(Exit.isSuccess(checked[0]));
        assert.isTrue(Predicate.isTagged(checked[1], 'PackFailed'));
      });
    },
    10_000,
  );

  it.effect(
    'does not trust a token the lock does not name',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory();
        const ran = yield* Ref.make(false);

        const live = yield* ownPid();

        yield* heldLock(root, live, 'another-runner');

        const outcome = yield* underBuildLock(root, Ref.set(ran, true)).pipe(
          withEnvironment({
            [LOCK_TOKEN_VARIABLE]: 'made-up',
          }),
          Effect.timeoutOption(Duration.millis(500)),
        );

        assert.isTrue(Option.isNone(outcome));
        const didRun = yield* Ref.get(ran);

        assert.isFalse(didRun);
      });
    },
    10_000,
  );
});
