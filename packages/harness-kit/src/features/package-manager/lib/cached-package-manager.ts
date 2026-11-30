import { Context, Effect, FileSystem, Function, MutableHashMap, Option, Path } from 'effect';

import { detectPackageManager } from '#src/features/package-manager/api/package-manager-detection.ts';
import { DetectionCache } from '#src/features/package-manager/model/detection-cache.ts';
import { PackageManagerChoice } from '#src/features/package-manager/model/package-manager-choice.ts';

/**
 * The file system and paths of the context, alone, which a cached detection keeps for whichever call runs it first.
 */
const fileServices = Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));

/**
 * The package manager of the project the folder lies in, detected once per folder and choice (`DetectionCache`), its
 * failure included; the chunk `projectPackageManager` loads.
 */
export const cachedPackageManager = Effect.fn('cachedPackageManager')(function* (folder: string) {
  const packageManagerChoice = yield* PackageManagerChoice;
  const detectionCache = yield* DetectionCache;
  const key = `${Option.getOrElse(packageManagerChoice, Function.constant(''))}:${folder}`;
  const known = MutableHashMap.get(detectionCache, key);

  if (Option.isSome(known)) {
    return yield* known.value;
  }

  const services = yield* fileServices;
  const once = yield* detectPackageManager(folder, packageManagerChoice).pipe(Effect.provideContext(services), Effect.cached);

  MutableHashMap.set(detectionCache, key, once);

  return yield* once;
});
