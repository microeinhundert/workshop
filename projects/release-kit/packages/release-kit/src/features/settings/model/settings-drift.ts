import { Array, Function, Match, Option, Result } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { environmentNamed, type IntendedEnvironment } from '#src/features/settings/model/intended-environments.ts';
import { refsText, sameRefs, sortedRefs } from '#src/features/settings/model/ref-policies.ts';
import type { Environment, PagesSource, RefPolicy } from '#src/shared/model/github-settings.ts';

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
 * Whether a Project has a Pages target, whose site `actions/deploy-pages` deploys.
 */
export const hasPagesTarget = (config: ReleaseConfig) => {
  return Array.some(config.targets, (target) => {
    return target.kind === 'pages';
  });
};

/**
 * What keeps a Pages target's site from deploying, with the step that clears it: a repository without a GitHub Pages
 * site, or one GitHub Pages builds from a branch, where `actions/deploy-pages` needs GitHub Actions as its source.
 * None for a site GitHub Actions builds, or a Project without a Pages target. `setup` never changes it.
 */
export const pagesProblems = (config: ReleaseConfig, source: Option.Option<PagesSource>): readonly string[] => {
  return Array.filterMap(config.targets, (target) => {
    if (target.kind !== 'pages') {
      return Result.failVoid;
    }

    return Option.match(source, {
      onNone: () => {
        return Result.succeed(`GitHub Pages is off for the repository, so the Pages target \`${target.workspace}\` has no site to deploy to: turn it on with GitHub Actions as its source (Settings, Pages, Source).`);
      },
      onSome: (found) => {
        if (found !== 'legacy') {
          return Result.failVoid;
        }

        return Result.succeed(`GitHub Pages builds the repository’s site from a branch, so the Pages target \`${target.workspace}\` cannot deploy to it: set its source to GitHub Actions (Settings, Pages, Source).`);
      },
    });
  });
};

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
 * Whether an environment lacks the reviewers its lane's approval needs. Reviewers a lane does not use are no drift:
 * `setup` never removes reviewers, which may be there for GitHub Enterprise's reasons it cannot see.
 */
const reviewersDrift = (intended: IntendedEnvironment, actual: Environment): Option.Option<string> => {
  if (intended.reviewed && Array.isReadonlyArrayEmpty(actual.reviewers)) {
    return Option.some(`the environment \`${actual.name}\` has no required reviewers, which its approval needs`);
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
