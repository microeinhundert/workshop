import { type ConfigFailure, withFixLine } from '@microeinhundert/kit-foundation';

import type { PackageManagerFailure } from '#src/features/package-manager/model/package-manager-failures.ts';
import { SettingsConfigBroken } from '#src/features/settings/model/settings-failures.ts';

/**
 * The failure for a configuration the settings cannot be synced with, or a project whose package manager the kit cannot
 * name.
 */
export const configBroken = (failure: ConfigFailure | PackageManagerFailure) => {
  return SettingsConfigBroken.make({
    message: withFixLine(failure),
  });
};
