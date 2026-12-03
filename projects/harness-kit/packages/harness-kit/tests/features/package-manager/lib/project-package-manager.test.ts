import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, MutableHashMap, Number, Option, Path, Ref } from 'effect';

import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import { DetectionCache, type Detections } from '#src/features/package-manager/model/detection-cache.ts';
import { PackageManagerChoice } from '#src/features/package-manager/model/package-manager-choice.ts';
import { managerCheckout } from '#tests/helpers/package-manager-checkouts.ts';

/**
 * The name of the package manager detected for the folder, or the tag of the failure.
 */
const detectedIn = (folder: string) => {
  return projectPackageManager(folder).pipe(
    Effect.match({
      onFailure: (failure) => {
        return failure._tag;
      },
      onSuccess: (manager) => {
        return manager.name;
      },
    }),
  );
};

layer(NodeServices.layer)('projectPackageManager', (it) => {
  it.effect('names npm, pnpm and bun from the lockfile of a checkout of each', () => {
    return Effect.gen(function* () {
      const npm = yield* managerCheckout('npm');
      const pnpm = yield* managerCheckout('pnpm');
      const bun = yield* managerCheckout('bun');

      const names = yield* Effect.all([detectedIn(npm), detectedIn(pnpm), detectedIn(bun)], {
        concurrency: 1,
      });

      assert.deepStrictEqual(names, ['npm', 'pnpm', 'bun']);
    });
  });

  it.effect('takes the packageManager field of package.json over the lockfile', () => {
    return Effect.gen(function* () {
      const root = yield* managerCheckout('npm', {
        'package.json': {
          name: 'fixture',
          packageManager: 'pnpm@9.12.0',
        },
      });

      const name = yield* detectedIn(root);

      assert.strictEqual(name, 'pnpm');
    });
  });

  it.effect('walks up from a workspace package to the folder whose lockfile tells, and names npm where none does', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* managerCheckout('bun', {
        'apps/web/package.json': {
          name: 'web',
        },
      });

      const bare = yield* temporaryDirectory();

      const names = yield* Effect.all([detectedIn(path.join(root, 'apps', 'web')), detectedIn(bare)], {
        concurrency: 1,
      });

      assert.deepStrictEqual(names, ['bun', 'npm']);
    });
  });

  it.effect('fails with a named configuration error for conflicting lockfiles and for yarn', () => {
    return Effect.gen(function* () {
      const conflicting = yield* managerCheckout('npm', {
        'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
      });

      const yarn = yield* temporaryDirectory({
        'package.json': {
          name: 'fixture',
        },
        'yarn.lock': '# yarn lockfile v1\n',
      });

      const conflict = yield* Effect.flip(projectPackageManager(conflicting));
      const unsupported = yield* Effect.flip(projectPackageManager(yarn));

      assert.deepStrictEqual([conflict._tag, unsupported._tag], ['PackageManagerConflict', 'PackageManagerUnsupported']);
      assert.include(conflict.message, 'package-lock.json, pnpm-lock.yaml');
      assert.include(unsupported.message, 'names the package manager yarn, which harness-kit does not run under');
    });
  });

  it.effect('takes the configuration’s packageManager over the checkout', () => {
    return Effect.gen(function* () {
      const root = yield* managerCheckout('pnpm');

      const name = yield* detectedIn(root).pipe(Effect.provideService(PackageManagerChoice, Option.some('bun')));

      assert.strictEqual(name, 'bun');
    });
  });

  it.effect('detects each folder once per call, so the Policies of one call share the detection', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* managerCheckout('pnpm');
      const detections: Detections = MutableHashMap.empty();

      const first = yield* detectedIn(root).pipe(Effect.provideService(DetectionCache, detections));
      yield* fileSystem.remove(path.join(root, 'pnpm-lock.yaml'));
      yield* writeFiles(root, {
        'bun.lock': '{}',
      });
      const second = yield* detectedIn(root).pipe(Effect.provideService(DetectionCache, detections));
      const fresh = yield* detectedIn(root).pipe(Effect.provideService(DetectionCache, MutableHashMap.empty()));

      assert.deepStrictEqual([first, second, fresh], ['pnpm', 'pnpm', 'bun']);
    });
  });

  it.effect('shares one detection among concurrent callers of one call, as the session-start checks are', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const root = yield* managerCheckout('pnpm');
      const reads = yield* Ref.make(0);
      const detections: Detections = MutableHashMap.empty();

      const counting = FileSystem.makeNoop({
        exists: (file) => {
          return fileSystem.exists(file);
        },
        readFileString: (file, encoding) => {
          return Effect.andThen(Ref.update(reads, Number.increment), fileSystem.readFileString(file, encoding));
        },
      });

      const names = yield* Effect.all([detectedIn(root), detectedIn(root), detectedIn(root)], {
        concurrency: 'unbounded',
      }).pipe(Effect.provideService(DetectionCache, detections), Effect.provideService(FileSystem.FileSystem, counting));

      const count = yield* Ref.get(reads);
      assert.deepStrictEqual([names, count], [['pnpm', 'pnpm', 'pnpm'], 1]);
    });
  });
});
