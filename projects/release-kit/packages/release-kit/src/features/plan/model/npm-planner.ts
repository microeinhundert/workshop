import { Array, Option, pipe, Result, Struct } from 'effect';

import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { laneEnvironment } from '#src/features/observe/model/deployments.ts';
import type { ObservedNpmTarget, ObservedState, ObservedVersion } from '#src/features/observe/model/observed-state.ts';
import { filesFact } from '#src/features/plan/model/files-gate.ts';
import { intendedVersion } from '#src/features/plan/model/lane-history.ts';
import { decideVersion, VersionDecision } from '#src/features/plan/model/npm-decision.ts';
import { laneDrift } from '#src/features/plan/model/npm-drift.ts';
import type { LaneSettled } from '#src/features/plan/model/npm-lane-moves.ts';
import { promotions } from '#src/features/plan/model/npm-promotions.ts';
import { countingRejection, deployedIn, type TargetVersion } from '#src/features/plan/model/npm-version.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import { requireObservedLane, type StagingLane } from '#src/features/plan/model/release-lanes.ts';
import type { LaneRelease, PlannedRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';
import { NPM_RELEASE_STEPS } from '#src/features/steps/model/step.ts';

/**
 * A version of a target in the lane it is staged into, and whether files are released with it ({@link filesFact}).
 */
interface VersionInLane {
  readonly files: Pick<LaneRelease, 'withFiles'>;
  readonly lane: StagingLane;
  readonly observed: ObservedVersion;
  readonly state: ObservedState;
  readonly target: ObservedNpmTarget;
}

/**
 * The release of a target's manifest version into its lane, from the run's commit, through every step of an npm
 * release.
 */
const plannedRelease = ({ files, lane, state, target }: VersionInLane): PlannedRelease => {
  return {
    ...files,
    commit: state.commit,
    distTag: lane.distTag,
    kind: 'npm',
    lane: lane.lane,
    prerelease: Option.isSome(preTagOf(target.version)),
    steps: NPM_RELEASE_STEPS,
    tag: target.tag.name,
    version: target.version,
    workspace: target.workspace,
  };
};

/**
 * A version of a target as it was made in the target's lane.
 */
const laneRelease = ({ files, lane, observed, target }: VersionInLane): LaneRelease => {
  return {
    ...files,
    lane: lane.lane,
    prerelease: Option.isSome(preTagOf(observed.version)),
    tag: observed.tag.name,
    version: observed.version,
    workspace: target.workspace,
  };
};

/**
 * A list with an entry added at its end.
 */
const appending = <Entry>(entry: Entry) => {
  return (list: readonly Entry[]) => {
    return Array.append(list, entry);
  };
};

/**
 * What each decision about a version of a target makes of the plan so far.
 */
const decisionCases = (inLane: VersionInLane, plan: ReleasePlan) => {
  const release = laneRelease(inLane);

  /**
   * The plan with the version's lane release added to one of its lists.
   */
  const listed = (list: 'approved' | 'awaitingApproval' | 'rejected' | 'superseded') => {
    return (): ReleasePlan => {
      return {
        ...plan,
        [list]: Array.append(plan[list], release),
      };
    };
  };

  return {
    Approved: listed('approved'),
    AwaitingApproval: listed('awaitingApproval'),
    Notice: ({ notice }: { readonly notice: string }) => {
      return Struct.evolve(plan, {
        notices: appending(notice),
      });
    },
    Rejected: listed('rejected'),
    Release: () => {
      return Struct.evolve(plan, {
        releases: appending(plannedRelease(inLane)),
      });
    },
    Superseded: listed('superseded'),
  };
};

/**
 * Adds {@link decideVersion}'s decisions about one version of a target, in its lane, to the plan so far: its
 * Deployment is the one in that lane, and its lane's intended release the newest one that succeeded there.
 */
const applyDecisions = (version: TargetVersion, inLane: VersionInLane, plan: ReleasePlan) => {
  const lane = {
    environment: laneEnvironment(version.config.name, inLane.lane.lane),
    workspace: version.target.workspace,
  };

  const decisions = decideVersion({
    bumped: Array.contains(inLane.state.bumped, version.target.workspace),
    config: version.config,
    current: version.current,
    intended: intendedVersion(version.target.deployments, lane),
    observed: deployedIn(version, inLane.observed, lane.environment),
    withFiles: inLane.files.withFiles === true,
    workspace: version.target.workspace,
  });

  return Array.reduce(decisions, plan, (sofar, decision) => {
    return VersionDecision.$match(decision, decisionCases(inLane, sofar));
  });
};

/**
 * An observed version of a target in the lane found for it, as the plan counts it ({@link countingRejection}).
 */
const inLaneOf = (version: TargetVersion, observed: ObservedVersion, lane: StagingLane): VersionInLane => {
  const { config, state, target } = version;

  return {
    files: filesFact(config, state, {
      version: observed.version,
      workspace: target.workspace,
    }),
    lane,
    observed: countingRejection(version, observed),
    state,
    target,
  };
};

/**
 * Adds what the plan decides about one version of a target to the plan so far: the version's lane
 * ({@link requireObservedLane}, or the notices that say why it has none), then {@link applyDecisions}.
 */
const planVersion = (version: TargetVersion) => {
  const { config, target } = version;

  return (plan: ReleasePlan, observed: ObservedVersion): ReleasePlan => {
    const lane = requireObservedLane(
      config,
      Struct.assign(target, {
        version: observed.version,
      }),
    );

    return Result.match(lane, {
      onFailure: (notices) => {
        return Struct.evolve(plan, {
          notices: Array.appendAll(notices),
        });
      },
      onSuccess: (found) => {
        return applyDecisions(version, inLaneOf(version, observed, found), plan);
      },
    });
  };
};

/**
 * Adds what the plan does about the versions of one observed npm target to the plan so far: its manifest's version,
 * then each earlier version, which the newer one never waits for.
 */
export const planNpmVersions = (config: ReleaseConfig, state: ObservedState, rejection: Option.Option<VersionReference>) => {
  return (plan: ReleasePlan, target: ObservedNpmTarget): ReleasePlan => {
    const withCurrent = planVersion({
      config,
      current: true,
      rejection,
      state,
      target,
    })(plan, target);

    return Array.reduce(
      target.earlier,
      withCurrent,
      planVersion({
        config,
        current: false,
        rejection,
        state,
        target,
      }),
    );
  };
};

/**
 * The versions a plan settles in their lanes for a target: the approvals it finishes, oldest first, then the
 * deployments it makes.
 */
const settledBy = (plan: ReleasePlan, workspace: string): readonly LaneSettled[] => {
  /**
   * Whether a settled version is the target's.
   */
  const isOfTarget = (entry: LaneSettled) => {
    return entry.workspace === workspace;
  };

  const approvals = pipe(
    Array.filter(plan.approved, isOfTarget),
    Array.sortWith((entry) => {
      return entry.version;
    }, VersionOrder),
  );

  return Array.appendAll(approvals, Array.filter(plan.deploys, isOfTarget));
};

/**
 * Adds what the plan does about the lanes of one observed npm target to the plan so far: its promotions along `after`
 * chains ({@link promotions}), then the drift of every lane it settles nothing in ({@link laneDrift}).
 */
export const planNpmLanes = (config: ReleaseConfig) => {
  return (plan: ReleasePlan, target: ObservedNpmTarget): ReleasePlan => {
    const promoted = promotions(config, target, settledBy(plan, target.workspace));

    const withPromotions = Struct.evolve(plan, {
      deploys: Array.appendAll(promoted.deploys),
      signOffs: Array.appendAll(promoted.signOffs),
    });

    const found = laneDrift(config, target, settledBy(withPromotions, target.workspace));

    return Struct.evolve(withPromotions, {
      drift: Array.appendAll(found.drift),
      notices: Array.appendAll(found.notices),
    });
  };
};
