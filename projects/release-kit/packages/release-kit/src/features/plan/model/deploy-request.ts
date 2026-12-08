import { Array, Function, Option, pipe, Predicate, Record, Result } from 'effect';

import type { Lane, ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { laneEnvironment } from '#src/features/observe/model/deployments.ts';
import type { ObservedNpmTarget, ObservedState } from '#src/features/observe/model/observed-state.ts';
import { intendedVersion, onceCurrent, rejectedIn } from '#src/features/plan/model/lane-history.ts';
import { isDeployedLane, laneDeploy, type LaneDeploy, npmLane, type NpmLane } from '#src/features/plan/model/lane-moves.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { acceptingLanes, carries, npmTargetOf } from '#src/features/plan/model/release-lanes.ts';

/**
 * A deployment a manual run or `release-kit deploy` asks for: a version of a target into a lane.
 */
export interface DeployRequest {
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
      return Result.fail([`\`target\` names \`${request.target}\`, which is no npm target of ${config.name} carrying the \`${request.lane}\` lane`]);
    }

    return Result.succeed({
      lane: npmLane(config, target.value, [request.lane, declared]),
      observed: observed.value,
    });
  };
};

/**
 * The problem of deploying a version into a lane that follows another (`after`) where it was never current there,
 * which would skip that lane's approval.
 */
const chainProblems = (config: ReleaseConfig, candidate: DeployCandidate, version: string): readonly string[] => {
  return Option.match(Option.fromUndefinedOr(candidate.lane.lane.after), {
    onNone: Function.constant([]),
    onSome: (after) => {
      const previous = {
        environment: laneEnvironment(config.name, after),
        workspace: candidate.observed.workspace,
      };

      if (onceCurrent(candidate.observed.deployments, previous, version)) {
        return [];
      }

      return [`${candidate.observed.workspace} ${version} was never current on \`${after}\`, the lane \`${candidate.lane.name}\` follows, so it cannot skip that lane's approval`];
    },
  });
};

/**
 * The problems of deploying a version into a candidate lane: the registry has not published it, the lane rejected it,
 * or {@link chainProblems}.
 */
const deployProblems = (config: ReleaseConfig, candidate: DeployCandidate, version: string): readonly string[] => {
  const label = `${candidate.observed.workspace} ${version}`;
  const unpublished = Array.contains(candidate.observed.published, version) ? [] : [`${label} is not published on the registry, so it cannot be deployed`];
  const rejected = rejectedIn(candidate.observed.deployments, candidate.lane.history, version) ? [`${label} was rejected for \`${candidate.lane.name}\`, so it is never deployed there`] : [];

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
export const requireDeploy = (config: ReleaseConfig, state: ObservedState, request: DeployRequest): Result.Result<Option.Option<LaneDeploy>, readonly string[]> => {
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
 * The deployment a manual run's `deploy` asks for ({@link requireDeploy}), none for any other run; never beside a
 * `reject` input.
 */
export const requireRequestedDeploy = (config: ReleaseConfig, state: ObservedState, event: ReleaseEvent): Result.Result<Option.Option<LaneDeploy>, readonly string[]> => {
  if (!ReleaseEventSchema.guards.dispatch(event) || Predicate.isUndefined(event.deploy)) {
    return Result.succeed(Option.none());
  }

  if (Predicate.isNotUndefined(event.reject)) {
    return Result.fail(['a manual run either records a rejection (`reject`) or deploys (`target`, `version`, `lane`), not both']);
  }

  return requireDeploy(config, state, {
    lane: event.deploy.lane,
    target: event.deploy.version.workspace,
    version: event.deploy.version.version,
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
 * The problems of the event that started a run: no lane accepts it ({@link acceptingLanes}), or the manual run's
 * deploy inputs are refused ({@link requireRequestedDeploy}). None where the run may plan.
 */
export const eventProblems = (config: ReleaseConfig, state: ObservedState, event: ReleaseEvent): readonly string[] => {
  if (Array.isReadonlyArrayEmpty(acceptingLanes(config, event, state.defaultBranch))) {
    return [`no lane of ${config.name} accepts ${describeEvent(event)}`];
  }

  return Result.match(requireRequestedDeploy(config, state, event), {
    onFailure: Function.identity,
    onSuccess: Function.constant([]),
  });
};
