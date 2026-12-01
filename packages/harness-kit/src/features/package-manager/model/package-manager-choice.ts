import { Context, Option } from 'effect';

import type { SupportedPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';

/**
 * The configuration's `packageManager`, which names the project's package manager in place of a detection; the Policy
 * source provides the loaded configuration's to its Policies. Where none is provided, the manager is detected.
 */
export const PackageManagerChoice = Context.Reference<Option.Option<SupportedPackageManager>>('@microeinhundert/harness-kit/features/package-manager/model/package-manager-choice/PackageManagerChoice', {
  defaultValue: Option.none,
});
