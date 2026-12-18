import { Array, Effect, Option, Path } from 'effect';

import { chainProtection, type ConfigChain } from '#src/features/settings/model/permission-settings.ts';

/**
 * A settings place as the chain reads it: the project's root, and the protection rules, where the place holds them.
 */
interface ProtectedPlace {
  readonly protection: Option.Option<readonly string[]>;
  readonly root: string;
}

/**
 * What a loaded configuration adds to the protection rules: the absolute files of its `extend` chain and its Policies.
 */
interface LoadedChain {
  readonly files: readonly string[];
  readonly policies: ConfigChain['policies'];
}

/**
 * The place with its protection rules extended to every file of the configuration's `extend` chain and every
 * override's allow file (`chainProtection`); a place without protection rules (a plugin's) stays as it is.
 */
export const chainedPlace = Effect.fnUntraced(function* <Place extends ProtectedPlace>(place: Place, config: LoadedChain) {
  const path = yield* Path.Path;

  const files = Array.map(config.files, (absolute) => {
    return {
      absolute,
      relative: path.relative(place.root, absolute),
    };
  });

  const placed: Place = {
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
