import { Array, Effect, Option, Path } from 'effect';

import type { SettingsPlace } from '#src/features/settings/lib/settings-place.ts';
import { chainProtection, type ConfigChain } from '#src/features/settings/model/permission-settings.ts';

/**
 * What a loaded configuration adds to the protection rules: the absolute files of its `extend` chain and its Policies.
 */
interface LoadedChain {
  readonly files: readonly string[];
  readonly policies: ConfigChain['policies'];
}

/**
 * The place with its protection rules extended to every file of the configuration's `extend` chain, the configuration
 * itself at its place, and every override's allow file (`chainProtection`); a place without protection rules (a
 * plugin's) stays as it is.
 */
export const chainedPlace = Effect.fnUntraced(function* (place: SettingsPlace, config: LoadedChain) {
  const path = yield* Path.Path;

  const files = Array.map(config.files, (file) => {
    const absolute = file === place.configFile ? place.configPlace.path : file;

    return {
      absolute,
      relative: path.relative(place.root, absolute),
    };
  });

  const placed: SettingsPlace = {
    ...place,
    protection: Option.map(place.protection, (rules) => {
      return chainProtection(rules, {
        files,
        policies: config.policies,
      });
    }),
  };

  return placed;
});
