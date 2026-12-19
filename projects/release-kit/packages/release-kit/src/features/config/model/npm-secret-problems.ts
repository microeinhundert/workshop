import { Array, Function, Option, Result } from 'effect';

import { DEFAULT_NPM_SECRET, type ReleaseConfig, type Target } from '#src/features/config/model/release-config.ts';

/**
 * The secret an npm target reads its token from, `secrets.npmToken` or the default.
 */
const secretOf = (target: Target) => {
  if (target.kind !== 'npm') {
    return DEFAULT_NPM_SECRET;
  }

  return target.secrets?.npmToken ?? DEFAULT_NPM_SECRET;
};

/**
 * The problems of the npm targets whose token secret differs from the first npm target's: the release job is one job
 * for every target of a Project and lists their staged versions with one token.
 */
export const npmSecretProblems = (config: ReleaseConfig): readonly string[] => {
  const npmTargets = Array.filterMap(config.targets, (target, index) => {
    if (target.kind !== 'npm') {
      return Result.failVoid;
    }

    return Result.succeed({
      index,
      target,
    });
  });

  return Option.match(Array.head(npmTargets), {
    onNone: Function.constant([]),
    onSome: (first) => {
      return Array.flatMap(npmTargets, ({ index, target }) => {
        if (secretOf(target) === secretOf(first.target)) {
          return [];
        }

        return [
          `\`targets[${index}].secrets.npmToken\` is \`${secretOf(target)}\`, but \`targets[${first.index}]\` reads \`${secretOf(first.target)}\`: the release job holds one npm token for every target of a Project; name the same secret in every npm target, or split them into Projects`,
        ];
      });
    },
  });
};
