import { Context, type Effect, MutableHashMap } from 'effect';

import type { PackageManagerFailure } from '#src/features/package-manager/model/package-manager-failures.ts';
import type { ProjectPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';

/**
 * The detections a process has made, by the folder asked about and the configuration's choice: the bin answers one
 * hook call per process, so the Policies of a call share each detection and none outlives the call.
 */
export type Detections = MutableHashMap.MutableHashMap<string, Effect.Effect<ProjectPackageManager, PackageManagerFailure>>;

/**
 * The process's detections, made on its first use; a test provides a fresh one where a folder changes between two
 * detections.
 */
export const DetectionCache = Context.Reference<Detections>('@microeinhundert/harness-kit/features/package-manager/model/detection-cache/DetectionCache', {
  defaultValue: MutableHashMap.empty,
});
