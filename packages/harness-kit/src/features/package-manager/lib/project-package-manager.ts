import { Effect } from 'effect';

import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';

/**
 * The detection, loaded on the first call that asks for the package manager, so a hook call that never does never
 * loads it.
 */
const detection = loadChunk(() => {
  return import('#src/features/package-manager/lib/cached-package-manager.ts');
});

/**
 * The package manager of the project the folder lies in (`ProjectPackageManager`): the configuration's
 * `packageManager` (`PackageManagerChoice`), else the `packageManager` field or the lockfiles of the nearest folder up
 * from `folder` that has either, else npm. Fails with `PackageManagerConflict` for lockfiles of several managers and
 * with `PackageManagerUnsupported` for a manager the kit does not run under. Each folder is detected once per hook
 * call, its failure included.
 */
export const projectPackageManager = (folder: string) => {
  return Effect.flatMap(detection, ({ cachedPackageManager }) => {
    return cachedPackageManager(folder);
  });
};
