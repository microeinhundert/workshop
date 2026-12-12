import { assert, layer } from '@effect/vitest';
import { sourceHashes } from '@microeinhundert/bundle-freshness/shared/lib/source-hashes.ts';
import { Effect, FileSystem, Path, Ref } from 'effect';

import { withEnvironment } from '#tests/helpers/session-state.ts';
import { ENSURE_BUILT_SERVICES, stagedPackage } from '#tests/helpers/staged-package.ts';
import { writeBuildFiles } from '#tooling/pack/build-files.ts';
import { BUNDLE } from '#tooling/pack/bundle-config.ts';
import { ensureKitBuilt } from '#tooling/pack/ensure-built.ts';
import { runKitBuild } from '#tooling/pack/run-build.ts';
import { buildKitInStaging } from '#tooling/pack/staged-build.ts';

layer(ENSURE_BUILT_SERVICES, {
  excludeTestServices: true,
})('Ensuring the bundle is built', (it) => {
  it.effect('builds a bundle that is not current, so that a single test file runs without a prior `npm run build`', () => {
    return Effect.gen(function* () {
      const { build, builds, root } = yield* stagedPackage;

      const built = yield* ensureKitBuilt(root, ['src'], build);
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

      yield* ensureKitBuilt(root, ['src'], build);
      yield* fileSystem.writeFileString(path.join(root, 'src', 'app', 'cli.ts'), 'export const changed = 1;\n');
      const rebuilt = yield* ensureKitBuilt(root, ['src'], build);

      assert.deepStrictEqual([rebuilt, yield* Ref.get(builds)], [true, 2]);
    });
  });

  it.effect('builds nothing when told not to, leaving the stale bundle for the tests to stop on', () => {
    return Effect.gen(function* () {
      const { build, builds, root } = yield* stagedPackage;

      const built = yield* ensureKitBuilt(root, ['src'], build).pipe(
        withEnvironment({
          [BUNDLE.noBuildVariable]: 'true',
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

      const built = yield* ensureKitBuilt(root, ['src'], build);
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
        return buildKitInStaging(dist, (staging) => {
          return Effect.gen(function* () {
            yield* fileSystem.writeFileString(path.join(staging, 'cli.mjs'), '');
            yield* fileSystem.writeFileString(path.join(staging, chunk), chunk);
            const hashes = yield* sourceHashes(root, ['src']);
            yield* fileSystem.writeFileString(path.join(staging, 'sources.sha256'), hashes);
            yield* writeBuildFiles(staging);
          });
        });
      };

      // The older build is in dist; the cache holds the newer one, of the same sources, and turbo writes its files over
      // the folder.
      yield* stagedBuild('rule-OLD.mjs');
      yield* fileSystem.writeFileString(path.join(dist, 'rule-NEW.mjs'), 'rule-NEW.mjs');
      yield* fileSystem.writeFileString(path.join(dist, 'files.txt'), 'cli.mjs\nrule-NEW.mjs\nsources.sha256\n');

      const rebuilt = yield* ensureKitBuilt(root, ['src'], stagedBuild('rule-NEW.mjs'));
      const files = yield* fileSystem.readDirectory(dist);
      const again = yield* ensureKitBuilt(root, ['src'], stagedBuild('rule-NEW.mjs'));

      assert.isTrue(rebuilt);
      assert.sameMembers(files, ['cli.mjs', 'files.txt', 'rule-NEW.mjs', 'sources.sha256']);
      assert.isFalse(again);
    });
  });

  it.effect('names the way to run suites that need no bundle when the build fails', () => {
    return Effect.gen(function* () {
      const { root } = yield* stagedPackage;

      // The package has no `tooling/pack/build.ts`, so the real build step exits non-zero; its output is captured into
      // the failure rather than written into the test run.
      const failure = yield* Effect.flip(ensureKitBuilt(root, ['src'], runKitBuild(root, 'capture')));

      assert.strictEqual(failure._tag, 'PackFailed');
      assert.include(failure.message, BUNDLE.noBuildVariable);
      assert.include(failure.message, 'Cannot find module');
      assert.include(failure.message, 'tooling/pack/build.ts');
    });
  });
});
