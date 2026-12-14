import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { ConfigProvider, Effect, FileSystem, Function, Number, Option, Path, Ref, String } from 'effect';

import { buildBundle } from '#src/shared/lib/build-bundle.ts';
import { bundleProblem } from '#src/shared/lib/bundle-problem.ts';
import { HeldLockToken, LOCK_FOLDER, LOCK_TOKEN_VARIABLE } from '#src/shared/lib/build-lock-owner.ts';
import { SOURCE_HASHES_FILE } from '#src/shared/lib/source-hashes.ts';
import { ENSURE_BUILT_SERVICES, ensureStaged, SLOW_BUILD, STAGED_CONFIG, stagedPackage } from '#tests/helpers/staged-package.ts';

/**
 * The build as `ensureBuilt` runs it, as a child process of the run that holds the lock: it finds the token of that
 * lock in its environment (`runBuild`), which `underBuildLock` trusts.
 */
const asChild = Effect.fn('asChild')(function* <Failure, Services>(build: Effect.Effect<unknown, Failure, Services>) {
  const heldLockToken = yield* HeldLockToken;

  const env = Option.match(heldLockToken, {
    onNone: Function.constant({}),
    onSome: (held) => {
      return {
        [LOCK_TOKEN_VARIABLE]: held,
      };
    },
  });

  return yield* build.pipe(
    Effect.provideService(HeldLockToken, Option.none()),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromEnv({
        env,
      }),
    ),
  );
});

layer(ENSURE_BUILT_SERVICES, {
  excludeTestServices: true,
})('The bundle build of a kit', (it) => {
  /**
   * What the build counts of the stand-in `vp pack` that it runs: how often it ran and how many ran at once.
   */
  const standInPack = Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const runs = yield* Ref.make(0);
    const running = yield* Ref.make(0);
    const overlap = yield* Ref.make(0);

    /**
     * The stand-in `vp pack`: counts its runs and the most that ran at once, takes {@link SLOW_BUILD} and writes a bin.
     */
    const pack = Effect.fn('pack')(function* (_packageRoot: string, folder: string) {
      yield* Ref.update(runs, Number.increment);

      const now = yield* Ref.updateAndGet(running, Number.increment);

      yield* Ref.update(overlap, (most) => {
        return Number.max(most, now);
      });
      yield* Effect.sleep(SLOW_BUILD);
      yield* fileSystem.writeFileString(path.join(folder, 'cli.mjs'), '');
      yield* Ref.update(running, Number.decrement);
    });

    return {
      overlap,
      pack,
      runs,
    };
  });

  it.effect('builds once when two test runs start at once, and leaves a current bundle, the hashes of its sources and no lock', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { root } = yield* stagedPackage;
      const { pack, runs } = yield* standInPack;
      const build = buildBundle(root, STAGED_CONFIG, pack);

      const built = yield* Effect.all([ensureStaged(root, asChild(build)), ensureStaged(root, asChild(build))], {
        concurrency: 'unbounded',
      });

      const siblings = yield* fileSystem.readDirectory(root);
      const hashes = yield* fileSystem.exists(path.join(root, SOURCE_HASHES_FILE));
      const again = yield* ensureStaged(root, asChild(build));

      assert.sameMembers(built, [true, false]);
      const count = yield* Ref.get(runs);

      assert.strictEqual(count, 1);
      assert.isTrue(hashes);
      assert.isFalse(again);
      assert.sameMembers(siblings, ['dist', 'package.json', 'src']);
      assert.notInclude(siblings, LOCK_FOLDER);
    });
  });

  it.effect('records the sources as they were before the pack, so an edit made while it bundled leaves the bundle stale', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { root } = yield* stagedPackage;

      /**
       * A stand-in `vp pack` during which a source is saved: the bundle it writes holds the source's earlier text.
       */
      const editedWhilePacking = Effect.fn('editedWhilePacking')(function* (packageRoot: string, folder: string) {
        yield* fileSystem.writeFileString(path.join(folder, 'cli.mjs'), '');
        yield* fileSystem.writeFileString(path.join(packageRoot, 'src', 'app', 'cli.ts'), 'export const EDITED = true;\n');
      });

      yield* buildBundle(root, STAGED_CONFIG, editedWhilePacking);

      const problem = yield* bundleProblem(root, STAGED_CONFIG, {
        sources: STAGED_CONFIG.ownSources,
      });

      assertSome(
        Option.map(problem, String.includes('src/app/cli.ts')),
        true,
      );
    });
  });

  it.effect('trusts the lock of the run that started it in the same process, without waiting for it', () => {
    return Effect.gen(function* () {
      const { root } = yield* stagedPackage;
      const { pack, runs } = yield* standInPack;

      const built = yield* ensureStaged(root, buildBundle(root, STAGED_CONFIG, pack));
      const count = yield* Ref.get(runs);

      assert.isTrue(built);
      assert.strictEqual(count, 1);
    });
  });

  it.effect('takes the lock itself, so that two builds started directly run one after the other', () => {
    return Effect.gen(function* () {
      const { root } = yield* stagedPackage;
      const { overlap, pack, runs } = yield* standInPack;
      const build = buildBundle(root, STAGED_CONFIG, pack);

      yield* Effect.all([build, build], {
        concurrency: 'unbounded',
      });

      const count = yield* Ref.get(runs);
      const most = yield* Ref.get(overlap);

      assert.strictEqual(count, 2);
      assert.strictEqual(most, 1);
    });
  });
});
