import { Array, Option, Result } from 'effect';

import type { Platform, PlatformId } from '#src/features/plugin/model/platform.ts';
import { hasEntry, type PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';

/**
 * Whether a plugin folder holds one of a platform's marker files.
 */
const isMarked = (snapshot: PluginSnapshot, platform: Platform) => {
  return Array.some(platform.markers, (marker) => {
    return hasEntry(snapshot, marker);
  });
};

/**
 * The markers of every platform, as the messages list them.
 */
const markerList = (platforms: readonly Platform[]) => {
  return Array.join(
    Array.map(platforms, (platform) => {
      return `${Array.join(platform.markers, ' or ')} (${platform.label})`;
    }),
    '; ',
  );
};

/**
 * The failure of a folder that holds the markers of more than one platform.
 */
const ambiguous = (marked: readonly Platform[]) => {
  const ids = Array.join(
    Array.map(marked, (platform) => {
      return platform.id;
    }),
    ', ',
  );

  return failure('plugin_platform_ambiguous', '.', `the folder holds the manifests of more than one platform (${ids}): keep each platform's plugin in a folder of its own, or name the platform with --platform`);
};

/**
 * The platform a plugin folder is checked for: the one the flag names, or else the only one whose marker the folder
 * holds. A folder that holds no platform's marker, or the markers of more than one, needs the flag.
 */
export const requirePlatform = (snapshot: PluginSnapshot, platforms: readonly Platform[], chosen: Option.Option<PlatformId>): Result.Result<Platform, Diagnostic> => {
  if (Option.isSome(chosen)) {
    return Result.fromOption(
      Array.findFirst(platforms, (platform) => {
        return platform.id === chosen.value;
      }),
      () => {
        return failure('plugin_platform_unknown', '.', `no platform is named ${chosen.value}`);
      },
    );
  }

  const marked = Array.filter(platforms, (platform) => {
    return isMarked(snapshot, platform);
  });

  return Array.match(marked, {
    onEmpty: () => {
      return Result.fail(failure('plugin_platform_unknown', '.', `the folder holds no plugin manifest: give it ${markerList(platforms)}, or name the platform with --platform`));
    },
    onNonEmpty: (found) => {
      if (Array.isReadonlyArrayNonEmpty(Array.tailNonEmpty(found))) {
        return Result.fail(ambiguous(found));
      }

      return Result.succeed(Array.headNonEmpty(found));
    },
  });
};
