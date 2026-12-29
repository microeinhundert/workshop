import { Array, Function, Option, pipe, Predicate, Record, Result } from 'effect';

import { carries, type Lane, type PagesTarget, type ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { laneEnvironment } from '#src/features/observe/model/deployments.ts';
import type { ObservedNpmTarget, ObservedSite, ObservedState } from '#src/features/observe/model/observed-state.ts';
import { deployTargetProblem } from '#src/features/plan/model/deploy-target-problem.ts';
import { hasBeenCurrent, intendedVersion, isRejectedIn } from '#src/features/plan/model/lane-history.ts';
import { isDeployedLane, laneDeploy, type LaneDeploy, npmLane, type NpmLane } from '#src/features/plan/model/npm-lane-moves.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { acceptingLanes, npmTargetOf, pagesTargetOf } from '#src/features/plan/model/release-lanes.ts';
import { releaseTag } from '#src/features/plan/model/release-tag.ts';
import type { SiteDeploy } from '#src/features/plan/model/site-deploy.ts';

/**
 * A deployment a manual run or `release-kit deploy` asks for: a version of a target into a lane.
 */
interface DeployRequest {
  readonly lane: string;
  readonly target: string;
  readonly version: string;
}

/**
 * A requested lane as a target carries it, with what release-kit observed of the target.
 */
interface DeployCandidate {
  readonly lane: NpmLane;
  readonly observed: ObservedNpmTarget;
}

/**
 * The lane a request names: declared, and fed by releases or manual runs rather than snapshots.
 */
const requireDeployLane = (config: ReleaseConfig, request: DeployRequest): Result.Result<Lane, readonly string[]> => {
  const declared = Record.get(config.lanes, request.lane);

  if (Option.isNone(declared)) {
    return Result.fail([`\`lane\` names \`${request.lane}\`, which ${config.name} does not declare`]);
  }

  if (!isDeployedLane(declared.value)) {
    return Result.fail([`\`lane\` names \`${request.lane}\`, a snapshot lane, which receives only its own snapshot releases`]);
  }

  return Result.succeed(declared.value);
};

/**
 * The npm target a request names, carrying its lane, with what release-kit observed of it.
 */
const requireDeployTarget = (config: ReleaseConfig, state: ObservedState, request: DeployRequest) => {
  return (declared: Lane): Result.Result<DeployCandidate, readonly string[]> => {
    const target = Option.filter(npmTargetOf(config, request.target), (found) => {
      return carries(found, request.lane, declared);
    });

    const observed = Array.findFirst(state.targets, (candidate) => {
      return candidate.workspace === request.target;
    });

    if (Option.isNone(target) || Option.isNone(observed)) {
      return Result.fail([deployTargetProblem(config, request)]);
    }

    return Result.succeed({
      lane: npmLane(config, target.value, [request.lane, declared]),
      observed: observed.value,
    });
  };
};

/**
 * The problem of deploying a version into a lane that follows another (`after`)
 * where it was never current there, which would skip that lane's approval.
 */
const chainProblems = (config: ReleaseConfig, candidate: DeployCandidate, version: string): readonly string[] => {
  return Option.match(Option.fromUndefinedOr(candidate.lane.lane.after), {
    onNone: Function.constant([]),
    onSome: (after) => {
      const previous = {
        environment: laneEnvironment(config.name, after),
        workspace: candidate.observed.workspace,
      };

      if (hasBeenCurrent(candidate.observed.deployments, previous, version)) {
        return [];
      }

      return [`${candidate.observed.workspace} ${version} was never current on \`${after}\`, the lane \`${candidate.lane.name}\` follows, so it cannot skip that lane's approval`];
    },
  });
};

/**
 * The problems of deploying a version into a candidate lane: the registry
 * has not published it, the lane rejected it, or {@link chainProblems}.
 */
const deployProblems = (config: ReleaseConfig, candidate: DeployCandidate, version: string): readonly string[] => {
  const label = `${candidate.observed.workspace} ${version}`;
  const unpublished = Array.contains(candidate.observed.published, version) ? [] : [`${label} is not published on the registry, so it cannot be deployed`];
  const rejected = isRejectedIn(candidate.observed.deployments, candidate.lane.history, version) ? [`${label} was rejected for \`${candidate.lane.name}\`, so it is never deployed there`] : [];

  return [...unpublished, ...rejected, ...chainProblems(config, candidate, version)];
};

/**
 * The deployment of a version into a candidate lane, none where the lane already intends it.
 */
const deployOf = (candidate: DeployCandidate, version: string): Option.Option<LaneDeploy> => {
  const intended = intendedVersion(candidate.observed.deployments, candidate.lane.history);

  if (Option.contains(intended, version)) {
    return Option.none();
  }

  return Option.some(laneDeploy(candidate.lane, version, intended));
};

/**
 * Checks a deploy request against the configuration and the observed state: the lane is declared and fed by releases
 * or manual runs, the target is one of the Project's npm targets and carries it, the registry has published the
 * version, the lane did not reject it, and (in a chain) it was once current on the lane before. The deployment it
 * makes, none where the lane already intends the version; the problems where it is refused.
 */
const requireDeploy = (config: ReleaseConfig, state: ObservedState, request: DeployRequest): Result.Result<Option.Option<LaneDeploy>, readonly string[]> => {
  return pipe(
    requireDeployLane(config, request),
    Result.flatMap(requireDeployTarget(config, state, request)),
    Result.flatMap((candidate) => {
      return Array.match(deployProblems(config, candidate, request.version), {
        onEmpty: () => {
          return Result.succeed(deployOf(candidate, request.version));
        },
        onNonEmpty: Result.fail,
      });
    }),
  );
};

/**
 * A requested lane as a Pages target carries it, with what release-kit observed of the target.
 */
interface SiteCandidate {
  readonly lane: Lane;
  readonly name: string;
  readonly observed: ObservedSite;
  readonly target: PagesTarget;
}

/**
 * The Pages target a request names, carrying its lane, with what release-kit observed of it.
 */
const requireSiteTarget = (config: ReleaseConfig, state: ObservedState, request: DeployRequest) => {
  return (declared: Lane): Result.Result<SiteCandidate, readonly string[]> => {
    const target = Option.filter(pagesTargetOf(config, request.target), (found) => {
      return carries(found, request.lane, declared);
    });

    const observed = Array.findFirst(state.sites, (candidate) => {
      return candidate.workspace === request.target;
    });

    if (Option.isNone(target) || Option.isNone(observed)) {
      return Result.fail([`\`target\` names \`${request.target}\`, a Pages target of ${config.name} that does not carry the \`${request.lane}\` lane`]);
    }

    return Result.succeed({
      lane: declared,
      name: request.lane,
      observed: observed.value,
      target: target.value,
    });
  };
};

/**
 * The problems of deploying a version of a Pages target into a lane: the lane rejected it, or it
 * was never current on the lane the requested one follows. Whether its GitHub Release carries a
 * site build is read when it deploys, since only the manifest's version's release is observed.
 */
const siteProblems = (config: ReleaseConfig, candidate: SiteCandidate, version: string): readonly string[] => {
  const { observed } = candidate;

  const history = {
    environment: laneEnvironment(config.name, candidate.name),
    workspace: observed.workspace,
  };

  const rejected = isRejectedIn(observed.deployments, history, version) ? [`${observed.workspace} ${version} was rejected for \`${candidate.name}\`, so it is never deployed there`] : [];

  const chain = Option.match(Option.fromUndefinedOr(candidate.lane.after), {
    onNone: Function.constant([]),
    onSome: (after) => {
      const previous = {
        environment: laneEnvironment(config.name, after),
        workspace: observed.workspace,
      };

      if (hasBeenCurrent(observed.deployments, previous, version)) {
        return [];
      }

      return [`${observed.workspace} ${version} was never current on \`${after}\`, the lane \`${candidate.name}\` follows, so it cannot skip that lane's approval`];
    },
  });

  return [...rejected, ...chain];
};

/**
 * The deployment of a version of a Pages target a request asks for, none where the lane already intends it.
 */
const siteDeployOf = (config: ReleaseConfig, candidate: SiteCandidate, version: string): Option.Option<SiteDeploy> => {
  const intended = intendedVersion(candidate.observed.deployments, {
    environment: laneEnvironment(config.name, candidate.name),
    workspace: candidate.observed.workspace,
  });

  if (Option.contains(intended, version)) {
    return Option.none();
  }

  const replaced = Option.match(intended, {
    onNone: Function.constant({}),
    onSome: (from) => {
      return {
        from,
      };
    },
  });

  return Option.some({
    ...replaced,
    lane: candidate.name,
    prerelease: Option.isSome(preTagOf(version)),
    signOff: false,
    tag: releaseTag(candidate.target, version),
    version,
    workspace: candidate.observed.workspace,
  });
};

/**
 * Checks a deploy request of a Pages target against the configuration and the observed state: the lane
 * is declared, fed by releases or manual runs and carried by the target, which the lane did not reject
 * the version for, and (in a chain) the version was once current on the lane before. The deployment it
 * makes, none where the lane already intends the version; the problems where it is refused.
 */
const requireSiteDeploy = (config: ReleaseConfig, state: ObservedState, request: DeployRequest): Result.Result<Option.Option<SiteDeploy>, readonly string[]> => {
  return pipe(
    requireDeployLane(config, request),
    Result.flatMap(requireSiteTarget(config, state, request)),
    Result.flatMap((candidate) => {
      return Array.match(siteProblems(config, candidate, request.version), {
        onEmpty: () => {
          return Result.succeed(siteDeployOf(config, candidate, request.version));
        },
        onNonEmpty: Result.fail,
      });
    }),
  );
};

/**
 * The deploy request of a manual run, none for any other run; refused beside a `reject` input.
 */
const requireRequest = (event: ReleaseEvent): Result.Result<Option.Option<DeployRequest>, readonly string[]> => {
  if (!ReleaseEventSchema.guards.dispatch(event) || Predicate.isUndefined(event.deploy)) {
    return Result.succeed(Option.none());
  }

  if (Predicate.isNotUndefined(event.reject)) {
    return Result.fail(['a manual run either records a rejection (`reject`) or deploys (`target`, `version`, `lane`), not both']);
  }

  return Result.succeed(
    Option.some({
      lane: event.deploy.lane,
      target: event.deploy.version.workspace,
      version: event.deploy.version.version,
    }),
  );
};

/**
 * Whether a request names a Pages target of the configuration,
 * whose deployments {@link requireRequestedSiteDeploy} checks.
 */
const namesSite = (config: ReleaseConfig, request: DeployRequest) => {
  return Option.isSome(pagesTargetOf(config, request.target));
};

/**
 * The deployment a manual run's `deploy` asks for of an npm target ({@link requireDeploy}), none for any other run or
 * a request of a Pages target; never beside a `reject` input.
 */
export const requireRequestedDeploy = (config: ReleaseConfig, state: ObservedState, event: ReleaseEvent): Result.Result<Option.Option<LaneDeploy>, readonly string[]> => {
  return Result.flatMap(requireRequest(event), (request) => {
    if (Option.isNone(request) || namesSite(config, request.value)) {
      return Result.succeed(Option.none());
    }

    return requireDeploy(config, state, request.value);
  });
};

/**
 * The deployment a manual run's `deploy` asks for of a Pages target
 * ({@link requireSiteDeploy}), none for any other run or a request of an npm target.
 */
export const requireRequestedSiteDeploy = (config: ReleaseConfig, state: ObservedState, event: ReleaseEvent): Result.Result<Option.Option<SiteDeploy>, readonly string[]> => {
  return Result.flatMap(requireRequest(event), (request) => {
    if (Option.isNone(request) || !namesSite(config, request.value)) {
      return Result.succeed(Option.none());
    }

    return requireSiteDeploy(config, state, request.value);
  });
};

/**
 * How a problem names an event.
 */
const describeEvent = (event: ReleaseEvent) => {
  return ReleaseEventSchema.match(event, {
    dispatch: ({ branch, deploy }) => {
      return Option.match(Option.fromUndefinedOr(deploy), {
        onNone: () => {
          return `a manual run on \`${branch}\``;
        },
        onSome: ({ lane }) => {
          return `a manual run deploying to \`${lane}\``;
        },
      });
    },
    pull_request: ({ number }) => {
      return `pull request #${number}`;
    },
    push: ({ branch }) => {
      return `a push to \`${branch}\``;
    },
  });
};

/**
 * The problems of the event that started a run: no lane accepts it ({@link acceptingLanes}), or the manual run's deploy
 * inputs are refused ({@link requireRequestedDeploy}, {@link requireRequestedSiteDeploy}). None where the run may plan.
 */
export const eventProblems = (config: ReleaseConfig, state: ObservedState, event: ReleaseEvent): readonly string[] => {
  if (Array.isReadonlyArrayEmpty(acceptingLanes(config, event, state.defaultBranch))) {
    return [`no lane of ${config.name} accepts ${describeEvent(event)}`];
  }

  const problems = Result.match(requireRequestedDeploy(config, state, event), {
    onFailure: Function.identity,
    onSuccess: Function.constant([]),
  });

  if (Array.isReadonlyArrayNonEmpty(problems)) {
    return problems;
  }

  return Result.match(requireRequestedSiteDeploy(config, state, event), {
    onFailure: Function.identity,
    onSuccess: Function.constant([]),
  });
};
