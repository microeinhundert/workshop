import { Array, Function, Option, pipe, Predicate } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import type { ObservedState } from '#src/features/observe/model/observed-state.ts';
import { parsedVersion } from '#src/features/plan/model/version-order.ts';
import type { ChangesetsPreState } from '#src/shared/model/changeset.ts';

/**
 * The pre tag of a prerelease version (`beta` of `1.3.0-beta.0`, `rc` of `1.3.0-rc.1+build-7`); none for a stable
 * version, whatever its build metadata holds (`1.2.0+sha-abc`), and none for a malformed one.
 */
export const preTagOf = (version: string): Option.Option<string> => {
  return pipe(
    parsedVersion(version),
    Option.flatMap(({ prerelease }) => {
      return Array.head(prerelease);
    }),
    Option.map((identifier) => {
      return `${identifier}`;
    }),
  );
};

/**
 * The problem of Changesets' own pre mode, `.changeset/pre.json`, which would take the whole repository into a train
 * where release-kit keeps one per Project's configuration: one message naming the configuration field to use instead,
 * none without the file. Pure, so that `plan` and the pull request check refuse it alike.
 */
export const preJsonProblems = (preJson: Option.Option<ChangesetsPreState>): readonly string[] => {
  return Option.match(preJson, {
    onNone: Function.constant([]),
    onSome: ({ tag }) => {
      return [`\`.changeset/pre.json\` puts the whole repository in Changesets' pre mode (tag \`${tag}\`), which release-kit never reads: delete it, and start the train with \`prerelease: '${tag}'\` in the \`release.config.ts\` of the Project it is for`];
    },
  });
};

/**
 * The problems of a Project's prerelease train for its observed npm targets: a target the registry has published no
 * stable version of, since npm makes a package's first version `latest` whatever its dist-tag. None outside a train.
 */
export const firstPrereleaseProblems = (config: ReleaseConfig, state: ObservedState): readonly string[] => {
  const { prerelease } = config;

  if (Predicate.isUndefined(prerelease)) {
    return [];
  }

  return Array.flatMap(state.targets, (target) => {
    const stable = Array.some(target.published, (version) => {
      return Option.isNone(preTagOf(version));
    });

    if (stable) {
      return [];
    }

    return [
      `\`${target.workspace}\` has no stable version on the registry, and npm makes a package's first version \`latest\`, so the \`${prerelease}\` train would publish a prerelease as \`latest\`: release a stable version of it first, or remove \`prerelease\` from the configuration`,
    ];
  });
};
