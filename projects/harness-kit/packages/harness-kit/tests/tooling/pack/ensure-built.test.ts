import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Clock, ConfigProvider, Duration, Effect, Fiber, FileSystem, Layer, Number, Option, Path, Ref } from 'effect';
import { Digest } from 'effect/crypto';

import { deadPid, heldLock } from '#tests/helpers/build-lock-files.ts';
import { withEnvironment } from '#tests/helpers/session-state.ts';
import { writeBuildFiles } from '#tooling/pack/build-files.ts';
import { HeldLockCheck, LOCK_FOLDER, OWNER_FILE, ownPid } from '#tooling/pack/build-lock-owner.ts';
import { STALE_LOCK_AGE } from '#tooling/pack/build-lock.ts';
import { ensureBuilt, NO_BUILD_VARIABLE } from '#tooling/pack/ensure-built.ts';
import { runBuild } from '#tooling/pack/run-build.ts';
import { SOURCE_HASHES_FILE, sourceHashes } from '#tooling/pack/source-hashes.ts';
import { buildInStaging } from '#tooling/pack/staged-build.ts';

/**
 * How long the stand-in build takes, so that a second runner arrives while the first one builds.
 */
const SLOW_BUILD = Duration.millis(300);

/**
 * A package with one source file and no bundle; `build` stands in for `npm run build`: it counts its runs, takes
 * {@link SLOW_BUILD} and writes a bundle with the hashes of the sources as they are.
 */
const stagedPackage = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const builds = yield* Ref.make(0);

  const root = yield* temporaryDirectory({
    'package.json': '{}\n',
    'src/app/cli.ts': 'export {};\n',
  });

  /**
   * The stand-in build.
   */
  const build = Effect.gen(function* () {
    yield* Ref.update(builds, Number.increment);
    yield* Effect.sleep(SLOW_BUILD);
    yield* fileSystem.makeDirectory(path.join(root, 'dist'), {
      recursive: true,
    });
    yield* fileSystem.writeFileString(path.join(root, 'dist', 'cli.mjs'), '');
    const hashes = yield* sourceHashes(root, ['src']);
    yield* fileSystem.writeFileString(path.join(root, SOURCE_HASHES_FILE), hashes);
    yield* writeBuildFiles(path.join(root, 'dist'));
  });

  return {
    build,
    builds,
    root,
  };
});

// A live clock, since the runners wait for one another on it. The environment is empty, so that
// `HARNESS_KIT_TEST_NO_BUILD=true` in the shell that runs the suite does not switch the builds off.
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
)('Ensuring the bundle is built', (it) => {
  it.effect('builds a bundle that is not current, so that a single test file runs without a prior `npm run build`', () => {
    return Effect.gen(function* () {
      const { build, builds, root } = yield* stagedPackage;

      const built = yield* ensureBuilt(root, ['src'], build);
      const count = yield* Ref.get(builds);

      assert.isTrue(built);
      assert.strictEqual(count, 1);
    });
  });

  it.effect('builds again once a source changed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { build, builds, root } = yield* stagedPackage;

      yield* ensureBuilt(root, ['src'], build);
      yield* fileSystem.writeFileString(path.join(root, 'src', 'app', 'cli.ts'), 'export const changed = 1;\n');
      const rebuilt = yield* ensureBuilt(root, ['src'], build);

      assert.deepStrictEqual([rebuilt, yield* Ref.get(builds)], [true, 2]);
    });
  });

  it.effect('builds nothing when told not to, leaving the stale bundle for the tests to stop on', () => {
    return Effect.gen(function* () {
      const { build, builds, root } = yield* stagedPackage;

      const built = yield* ensureBuilt(root, ['src'], build).pipe(
        withEnvironment({
          [NO_BUILD_VARIABLE]: 'true',
        }),
      );

      const count = yield* Ref.get(builds);

      assert.isFalse(built);
      assert.strictEqual(count, 0);
    });
  });

  it.effect('builds nothing for a current bundle', () => {
    return Effect.gen(function* () {
      const { build, builds, root } = yield* stagedPackage;

      yield* build;

      const built = yield* ensureBuilt(root, ['src'], build);
      const count = yield* Ref.get(builds);

      assert.isFalse(built);
      assert.strictEqual(count, 1);
    });
  });

  it.effect('rebuilds a dist that a cache restore filled with the files of another build over an older one, leaving only the newer build', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { root } = yield* stagedPackage;
      const dist = path.join(root, 'dist');

      /**
       * A staged build, as `npm run build` runs it, whose one chunk is named for the build.
       */
      const stagedBuild = (chunk: string) => {
        return buildInStaging(dist, (staging) => {
          return Effect.gen(function* () {
            yield* fileSystem.writeFileString(path.join(staging, 'cli.mjs'), '');
            yield* fileSystem.writeFileString(path.join(staging, chunk), chunk);
            const hashes = yield* sourceHashes(root, ['src']);
            yield* fileSystem.writeFileString(path.join(staging, 'sources.sha256'), hashes);
            yield* writeBuildFiles(staging);
          });
        });
      };

      // The older build is in dist; the cache holds the newer one, of the same sources, and turbo writes its files over the folder.
      yield* stagedBuild('rule-OLD.mjs');
      yield* fileSystem.writeFileString(path.join(dist, 'rule-NEW.mjs'), 'rule-NEW.mjs');
      yield* fileSystem.writeFileString(path.join(dist, 'files.txt'), 'cli.mjs\nrule-NEW.mjs\nsources.sha256\n');

      const rebuilt = yield* ensureBuilt(root, ['src'], stagedBuild('rule-NEW.mjs'));
      const files = yield* fileSystem.readDirectory(dist);
      const again = yield* ensureBuilt(root, ['src'], stagedBuild('rule-NEW.mjs'));

      assert.isTrue(rebuilt);
      assert.sameMembers(files, ['cli.mjs', 'files.txt', 'rule-NEW.mjs', 'sources.sha256']);
      assert.isFalse(again);
    });
  });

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

  it.effect('names the way to run suites that need no bundle when the build fails', () => {
    return Effect.gen(function* () {
      const { root } = yield* stagedPackage;

      // The package has no `tooling/pack/build.ts`, so the real build step exits non-zero; its output is captured into the
      // failure rather than written into the test run.
      const failure = yield* Effect.flip(ensureBuilt(root, ['src'], runBuild(root, 'capture')));

      assert.strictEqual(failure._tag, 'PackFailed');
      assert.include(failure.message, NO_BUILD_VARIABLE);
      assert.include(failure.message, 'Cannot find module');
      assert.include(failure.message, 'tooling/pack/build.ts');
    });
  });

  it.effect('carries what a failed build wrote to standard output when it wrote nothing to standard error', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { root } = yield* stagedPackage;

      yield* fileSystem.makeDirectory(path.join(root, 'tooling', 'pack'), { recursive: true });
      yield* fileSystem.writeFileString(path.join(root, 'tooling', 'pack', 'build.ts'), "console.log('pack found a cycle');\nprocess.exitCode = 1;\n");

      const failure = yield* Effect.flip(ensureBuilt(root, ['src'], runBuild(root, 'capture')));

      assert.include(failure.message, 'pack found a cycle');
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
