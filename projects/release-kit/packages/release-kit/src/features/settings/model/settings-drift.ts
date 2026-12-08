import { Array, Function, Match, Option, Result } from 'effect';

import { environmentNamed, type IntendedEnvironment } from '#src/features/settings/model/intended-environments.ts';
import { refsText, sameRefs, sortedRefs } from '#src/features/settings/model/ref-policies.ts';
import type { Environment, RefPolicy } from '#src/shared/model/github-settings.ts';

/**
 * The repository's settings as release-kit reads them: its environments, whether immutable releases are on, the names
 * of the secrets its jobs can read, and the lane-instance environments with no active Deployment.
 */
export interface ObservedSettings {
  readonly environments: readonly Environment[];
  readonly immutableReleases: boolean;
  readonly secrets: readonly string[];
  readonly staleInstances: readonly string[];
}

/**
 * The refs an environment accepts, as a person reads them.
 */
const acceptedText = (environment: Environment) => {
  return Match.value(environment.refMode).pipe(
    Match.when('any', Function.constant('any ref')),
    Match.when('protected', Function.constant('the protected branches')),
    Match.when('custom', () => {
      return refsText(sortedRefs(environment.refs));
    }),
    Match.exhaustive,
  );
};

/**
 * How an environment that should accept any ref differs: it limits them.
 */
const limitedDrift = (actual: Environment): Option.Option<string> => {
  if (actual.refMode !== 'any') {
    return Option.some(`the environment \`${actual.name}\` accepts only ${acceptedText(actual)}, where any ref may deploy`);
  }

  return Option.none();
};

/**
 * How an environment that should accept only the given refs differs: it accepts others.
 */
const customDrift = (actual: Environment, refs: readonly RefPolicy[]): Option.Option<string> => {
  if (actual.refMode === 'custom' && sameRefs(sortedRefs(actual.refs), refs)) {
    return Option.none();
  }

  return Option.some(`the environment \`${actual.name}\` accepts ${acceptedText(actual)}, not only ${refsText(refs)}`);
};

/**
 * What an environment accepts that differs from the refs `setup` gives it, none where it accepts those.
 */
const refsDrift = (intended: IntendedEnvironment, actual: Environment) => {
  return Option.match(intended.refs, {
    onNone: () => {
      return limitedDrift(actual);
    },
    onSome: (refs) => {
      return customDrift(actual, refs);
    },
  });
};

/**
 * Whether an environment's reviewers differ from what `setup` gives it, and how.
 */
const reviewersDrift = (intended: IntendedEnvironment, actual: Environment): Option.Option<string> => {
  const reviewed = Array.isReadonlyArrayNonEmpty(actual.reviewers);

  if (intended.reviewed && !reviewed) {
    return Option.some(`the environment \`${actual.name}\` has no required reviewers, which its approval needs`);
  }

  if (!intended.reviewed && reviewed) {
    return Option.some(`the environment \`${actual.name}\` has required reviewers, which its lane does not use`);
  }

  return Option.none();
};

/**
 * How one environment differs from what `setup` makes of it.
 */
const environmentDrift = (environments: readonly Environment[]) => {
  return (intended: IntendedEnvironment): readonly string[] => {
    return Option.match(environmentNamed(environments, intended.name), {
      onNone: () => {
        return [`the environment \`${intended.name}\` does not exist`];
      },
      onSome: (actual) => {
        return Array.getSomes([refsDrift(intended, actual), reviewersDrift(intended, actual)]);
      },
    });
  };
};

/**
 * A warning for each secret the jobs read that the repository lacks.
 */
const secretsDrift = (secrets: readonly string[], present: readonly string[]) => {
  return Array.filterMap(secrets, (secret) => {
    if (Array.contains(present, secret)) {
      return Result.failVoid;
    }

    return Result.succeed(`the repository has no secret \`${secret}\``);
  });
};

/**
 * The warning about immutable releases, none where they are on.
 */
const immutableDrift = (on: boolean): readonly string[] => {
  if (on) {
    return [];
  }

  return ['immutable releases are off'];
};

/**
 * How the repository's settings differ from what `setup` makes, one warning each: a lane's environment missing or
 * accepting other refs or reviewers, immutable releases off, a secret the jobs read missing, and a lane instance's
 * environment left with no active Deployment. None where `setup` would change nothing.
 */
export const settingsDrift = (intended: readonly IntendedEnvironment[], secrets: readonly string[], observed: ObservedSettings): readonly string[] => {
  const stale = Array.map(observed.staleInstances, (name) => {
    return `the lane-instance environment \`${name}\` has no active Deployment`;
  });

  return Array.flatten([Array.flatMap(intended, environmentDrift(observed.environments)), immutableDrift(observed.immutableReleases), secretsDrift(secrets, observed.secrets), stale]);
};
