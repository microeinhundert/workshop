import { Array, Function, Option, pipe, Predicate, Record, Result, String } from 'effect';

import { carries, DEFAULT_NPM_SECRET, type Lane, type ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { laneEnvironment } from '#src/features/observe/model/deployments.ts';
import { releaseTagPattern } from '#src/features/plan/model/release-tag.ts';
import { laneApprovals, lanesByName } from '#src/features/settings/model/lane-approvals.ts';
import { refsText, sortedRefs } from '#src/features/settings/model/ref-policies.ts';
import type { Environment, EnvironmentProtection, RefPolicy, Reviewer, StoredRefPolicy } from '#src/shared/model/github-settings.ts';

/**
 * The lane-instance template of a `pull_request` lane that names none.
 */
const DEFAULT_INSTANCE = 'pr-{number}';

/**
 * The placeholder of a lane-instance template that stands for the pull request's number.
 */
const NUMBER_PLACEHOLDER = '{number}';

/**
 * A pull request's number, as a lane instance's name holds it.
 */
const DIGITS = /^[0-9]+$/u;

/**
 * A lane's environment as `setup` makes it: its name, the refs it accepts (none for any ref) and whether its jobs wait
 * for required reviewers.
 */
export interface IntendedEnvironment {
  readonly name: string;
  readonly refs: Option.Option<readonly RefPolicy[]>;
  readonly reviewed: boolean;
}

/**
 * A branch ref.
 */
const branchRef = (name: string): RefPolicy => {
  return {
    name,
    type: 'branch',
  };
};

/**
 * The tag patterns of the targets that carry a lane.
 */
const tagRefs = (config: ReleaseConfig, name: string, lane: Lane) => {
  return Array.filterMap(config.targets, (target) => {
    if (!carries(target, name, lane)) {
      return Result.failVoid;
    }

    return Result.succeed<RefPolicy>({
      name: releaseTagPattern(target),
      type: 'tag',
    });
  });
};

/**
 * The refs a lane's environment accepts: a `push` lane's its branches, a `release` lane's the default branch and the
 * tag pattern of each target that carries it, any ref (none) for the rest.
 */
const laneRefs = (config: ReleaseConfig, [name, lane]: readonly [string, Lane], defaultBranch: string): Option.Option<readonly RefPolicy[]> => {
  if (Predicate.isObject(lane.source)) {
    return Option.some(sortedRefs(Array.map(lane.source.push.branches, branchRef)));
  }

  if (lane.source !== 'release') {
    return Option.none();
  }

  return Option.some(sortedRefs(Array.prepend(tagRefs(config, name, lane), branchRef(defaultBranch))));
};

/**
 * The lanes `setup` makes an environment for: every lane that is no `pull_request` lane (whose lane instances come
 * and go), as `[name, lane]`, by name.
 */
const environmentLanes = (config: ReleaseConfig) => {
  return Array.filter(lanesByName(config), ([, lane]) => {
    return lane.source !== 'pull_request';
  });
};

/**
 * The environments `setup` makes, one per lane of {@link environmentLanes}, by name: each accepting {@link laneRefs},
 * and reviewed where a target's approval there is the environment's reviewers.
 */
export const intendedEnvironments = (config: ReleaseConfig, defaultBranch: string, reviewersAvailable: boolean): readonly IntendedEnvironment[] => {
  const approvals = laneApprovals(config, reviewersAvailable);

  return Array.map(environmentLanes(config), (entry) => {
    const [name] = entry;

    return {
      name: laneEnvironment(config.name, name),
      refs: laneRefs(config, entry, defaultBranch),
      reviewed: Array.some(approvals, (approval) => {
        return approval.lane === name && approval.mechanism === 'reviewers';
      }),
    };
  });
};

/**
 * The names of the environments `setup` makes, which need no read of the repository.
 */
export const intendedEnvironmentNames = (config: ReleaseConfig) => {
  return Array.map(environmentLanes(config), ([name]) => {
    return laneEnvironment(config.name, name);
  });
};

/**
 * The secrets the Project's jobs read: each npm target's token, its `secrets.npmToken` or `NPM_TOKEN`, by name.
 */
export const requiredSecrets = (config: ReleaseConfig) => {
  return pipe(
    config.targets,
    Array.filterMap((target) => {
      if (target.kind !== 'npm') {
        return Result.failVoid;
      }

      return Result.succeed(target.secrets?.npmToken ?? DEFAULT_NPM_SECRET);
    }),
    Array.dedupe,
    Array.sort(String.Order),
  );
};

/**
 * Whether the part of an environment's name after `<project>/` is a lane instance of a template: the template's text
 * around `{number}`, with a number in its place.
 */
const isInstanceOf = (rest: string) => {
  return (template: string) => {
    const [prefix, ...after] = String.split(template, NUMBER_PLACEHOLDER);
    const suffix = Array.join(after, NUMBER_PLACEHOLDER);

    if (!pipe(rest, String.startsWith(prefix)) || !pipe(rest, String.endsWith(suffix)) || rest.length <= prefix.length + suffix.length) {
      return false;
    }

    return DIGITS.test(pipe(rest, String.slice(prefix.length, rest.length - suffix.length)));
  };
};

/**
 * Whether an environment is one of a pull request's lane instances of the Project: `<project>/` and a `pull_request`
 * lane's instance template, or `pr-{number}`, with a number in it.
 */
export const isLaneInstance = (config: ReleaseConfig): Predicate.Predicate<string> => {
  const templates = pipe(
    Record.values(config.lanes),
    Array.filterMap((lane) => {
      if (lane.source !== 'pull_request') {
        return Result.failVoid;
      }

      return Result.succeed(lane.instance ?? DEFAULT_INSTANCE);
    }),
    Array.append(DEFAULT_INSTANCE),
  );

  const project = `${config.name}/`;

  return (environment) => {
    return pipe(environment, String.startsWith(project)) && Array.some(templates, isInstanceOf(pipe(environment, String.slice(project.length))));
  };
};

/**
 * The repository's environment of a name, none where it lacks it.
 */
export const environmentNamed = (environments: readonly Environment[], name: string) => {
  return Array.findFirst(environments, (environment) => {
    return environment.name === name;
  });
};

/**
 * Whether an environment accepts only the refs of its custom policies.
 */
export const isCustom = (environment: Environment) => {
  return environment.refMode === 'custom';
};

/**
 * The refs of an environment's custom policies, none unless it accepts only those.
 */
export const customRefs = (environment: Environment): readonly StoredRefPolicy[] => {
  if (!isCustom(environment)) {
    return [];
  }

  return environment.refs;
};

/**
 * The protection `setup` gives an environment with the given reviewers: custom refs where it names refs, any ref
 * otherwise, and the wait timer and self-review rule it has, which `setup` leaves as they are.
 */
export const intendedProtection = (intended: IntendedEnvironment, reviewers: readonly Reviewer[], actual: Option.Option<Environment>): EnvironmentProtection => {
  return {
    preventSelfReview: Option.exists(actual, (environment) => {
      return environment.preventSelfReview;
    }),
    refMode: Option.match(intended.refs, {
      onNone: Function.constant('any'),
      onSome: Function.constant('custom'),
    }),
    reviewers,
    waitTimer: Option.match(actual, {
      onNone: Function.constant(0),
      onSome: (environment) => {
        return environment.waitTimer;
      },
    }),
  };
};

/**
 * Whether two lists of texts hold the same texts in the same order.
 */
const sameTexts = Array.makeEquivalence(String.Equivalence);

/**
 * Reviewers as sorted keys, `User:41`, so that two sets compare in any order.
 */
const reviewerKeys = (reviewers: readonly Reviewer[]) => {
  return pipe(
    reviewers,
    Array.map((reviewer) => {
      return `${reviewer.type}:${reviewer.id}`;
    }),
    Array.sort(String.Order),
  );
};

/**
 * Whether two sets of reviewers are the same people and teams, in any order.
 */
const areSameReviewers = (first: readonly Reviewer[], second: readonly Reviewer[]) => {
  return sameTexts(reviewerKeys(first), reviewerKeys(second));
};

/**
 * Whether an environment, where it exists, lacks the given protection.
 */
export const lacksProtection = (actual: Option.Option<Environment>, protection: EnvironmentProtection) => {
  return Option.match(actual, {
    onNone: Function.constTrue,
    onSome: (environment) => {
      return environment.refMode !== protection.refMode || !areSameReviewers(environment.reviewers, protection.reviewers);
    },
  });
};

/**
 * What `setup` made of an environment, as a person reads it.
 */
export const environmentSetUp = (intended: IntendedEnvironment, protection: EnvironmentProtection) => {
  const accepted = Option.match(intended.refs, {
    onNone: Function.constant('any ref'),
    onSome: refsText,
  });

  const reviewed = Array.isReadonlyArrayEmpty(protection.reviewers) ? 'no required reviewers' : 'required reviewers';

  return `Set up the environment \`${intended.name}\`: it accepts ${accepted}, with ${reviewed}.`;
};
