import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { ConfigProvider, Duration, Effect, Fiber, FileSystem, Layer, Number, Option, Path, Ref } from 'effect';
import { Digest } from 'effect/crypto';

import { deadPid, heldLock } from '#tests/helpers/build-lock-files.ts';
import { withEnvironment } from '#tests/helpers/session-state.ts';
import { HeldLockToken, LOCK_FOLDER, LOCK_TOKEN_VARIABLE, OWNER_FILE, ownPid, readOwner } from '#tooling/pack/build-lock-owner.ts';
import { buildLock, underBuildLock } from '#tooling/pack/build-lock.ts';
import { ensureBuilt } from '#tooling/pack/ensure-built.ts';

/**
 * How long the stand-in swap takes, so that a second builder arrives while the first one swaps.
 */
const SLOW_SWAP = Duration.millis(300);

/**
 * A swap of `dist/` that tells how many swaps ran at once, at most.
 */
const countingSwap = Effect.fn('countingSwap')(function* () {
  const running = yield* Ref.make(0);
  const most = yield* Ref.make(0);

  /**
   * The swap: counts the swaps that run at once.
   */
  const swap = Effect.gen(function* () {
    const now = yield* Ref.updateAndGet(running, Number.increment);

    yield* Ref.update(most, (seen) => {
      return Number.max(seen, now);
    });
    yield* Effect.sleep(SLOW_SWAP);
    yield* Ref.update(running, Number.decrement);
  });

  return {
    most,
    swap,
  };
});

// A live clock, since the runners wait for one another on it; an empty environment, so that the shell's does not matter.
layer(
  Layer.mergeAll(
    NodeServices.layer,
    Digest.layerWebCrypto,
    ConfigProvider.layer(
      ConfigProvider.fromEnv({
        env: {},
      }),
    ),
  ),
  {
    excludeTestServices: true,
  },
)('The build lock', (it) => {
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

  it.effect(
    'swaps one build at a time when `ensureBuilt` and a direct build run at once',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory({
          'package.json': '{}\n',
          'src/app/cli.ts': 'export {};\n',
        });

        const { most, swap } = yield* countingSwap();

        yield* Effect.all([ensureBuilt(root, ['src'], swap), underBuildLock(root, swap)], {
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

        // The nested build reads the token as the child process does, from its environment.
        /**
         * The nested build.
         */
        const child = Effect.gen(function* () {
          const heldLockToken = yield* HeldLockToken;
          const token = Option.getOrThrow(heldLockToken);

          yield* underBuildLock(root, Ref.set(ran, true)).pipe(
            withEnvironment({
              [LOCK_TOKEN_VARIABLE]: token,
            }),
            Effect.timeout(Duration.seconds(2)),
          );
        });

        yield* ensureBuilt(root, ['src'], child);

        const didRun = yield* Ref.get(ran);

        assert.isTrue(didRun);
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
