import { Context, Effect, FileSystem, Function, MutableHashMap, Option, Path } from 'effect';

import { detectPackageManager } from '#src/features/package-manager/api/package-manager-detection.ts';
import { DetectionCache } from '#src/features/package-manager/model/detection-cache.ts';
import { PackageManagerChoice } from '#src/features/package-manager/model/package-manager-choice.ts';

/**
 * The file system and paths of the context, alone, which a cached detection keeps for whichever call runs it first.
 */
const fileServices = Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));

/**
 * The package manager of the project the folder lies in (`ProjectPackageManager`): the configuration's
 * `packageManager` (`PackageManagerChoice`), else the `packageManager` field or the lockfiles of the nearest folder up
 * from `folder` that has either, else npm. Fails with `PackageManagerConflict` for lockfiles of several managers and
 * with `PackageManagerUnsupported` for a manager the kit does not run under. Each folder is detected once per hook
 * call and choice (`DetectionCache`), its failure included: the lookup and the insert of a new detection happen in one
 * synchronous step, so concurrent callers (the session-start checks of one call) share the first one's detection.
 */
export const projectPackageManager = Effect.fn('projectPackageManager')(function* (folder: string) {
  const packageManagerChoice = yield* PackageManagerChoice;
  const detectionCache = yield* DetectionCache;
  const key = `${Option.getOrElse(packageManagerChoice, Function.constant(''))}:${folder}`;
  const services = yield* fileServices;
  const fresh = yield* detectPackageManager(folder, packageManagerChoice).pipe(Effect.provideContext(services), Effect.cached);

  const entry = yield* Effect.sync(() => {
    return Option.getOrElse(MutableHashMap.get(detectionCache, key), () => {
      MutableHashMap.set(detectionCache, key, fresh);

      return fresh;
    });
  });

  return yield* entry;
});
