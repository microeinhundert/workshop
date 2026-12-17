import { Array, Option, Result } from 'effect';

import type { CheckOptions } from '#src/features/plugin/model/check-options.ts';
import { packageDiagnostics } from '#src/features/plugin/model/package-rules.ts';
import { requirePlatform } from '#src/features/plugin/model/platform-detection.ts';
import type { ComponentGroup, Platform, PlatformId } from '#src/features/plugin/model/platform.ts';
import { type PackageEntry, type PluginSnapshot, topLevelName } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, warning } from '#src/shared/model/diagnostic.ts';

/**
 * What checking one plugin gives: the platform it was checked for, its identity where the manifest declares it, the
 * parts that passed, by kind, and every problem found.
 */
export interface PluginReport {
  readonly components: readonly ComponentGroup[];
  readonly diagnostics: readonly Diagnostic[];
  readonly name: Option.Option<string>;
  readonly platform: Option.Option<PlatformId>;
  readonly version: Option.Option<string>;
}

/**
 * Whether a platform packages an entry: it does when it packages the folder's top-level entry the entry lies in.
 */
const isPackagedBy = (platform: Platform, entry: PackageEntry) => {
  return platform.isPackaged(topLevelName(entry.path));
};

/**
 * The part of a plugin folder a platform packages.
 */
export const packagedSnapshot = (platform: Platform, snapshot: PluginSnapshot): PluginSnapshot => {
  return {
    entries: Array.filter(snapshot.entries, (entry) => {
      return isPackagedBy(platform, entry);
    }),
  };
};

/**
 * The warnings of the folder's top-level entries the platform does not package, which the check skips.
 */
const unpackagedDiagnostics = (platform: Platform, snapshot: PluginSnapshot): readonly Diagnostic[] => {
  return Array.filterMap(snapshot.entries, (entry) => {
    if (topLevelName(entry.path) !== entry.path || isPackagedBy(platform, entry)) {
      return Result.failVoid;
    }

    return Result.succeed(warning('package_entry_ignored', entry.path, `${platform.label} does not package it, so it is not checked and does not ship`));
  });
};

/**
 * The report of a plugin folder checked for one platform: the folder's packaging, then the platform's rules.
 */
const platformReport = (platform: Platform, snapshot: PluginSnapshot, options: CheckOptions): PluginReport => {
  const packaged = packagedSnapshot(platform, snapshot);
  const check = platform.check(packaged, options);

  return {
    components: check.components,
    diagnostics: [...unpackagedDiagnostics(platform, snapshot), ...packageDiagnostics(platform, packaged), ...check.diagnostics],
    name: check.name,
    platform: Option.some(platform.id),
    version: check.version,
  };
};

/**
 * Checks a plugin folder: recognises its platform (or takes the one the options name), then checks what that platform
 * packages against the platform's rules for the target.
 */
export const checkPlugin = (snapshot: PluginSnapshot, platforms: readonly Platform[], options: CheckOptions): PluginReport => {
  return Result.match(requirePlatform(snapshot, platforms, options.platform), {
    onFailure: (diagnostic) => {
      return {
        components: [],
        diagnostics: [diagnostic],
        name: Option.none(),
        platform: Option.none(),
        version: Option.none(),
      };
    },
    onSuccess: (platform) => {
      return platformReport(platform, snapshot, options);
    },
  });
};
