import { Array, Option, pipe, Result, Schema, Struct } from 'effect';

import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import { LaneNameSchema, type ReleaseConfig, TargetSchema } from '#src/features/config/model/release-config.ts';
import { deploymentOf, laneEnvironment } from '#src/features/observe/model/deployments.ts';
import type { ObservedNpmTarget, ObservedState, ObservedVersion } from '#src/features/observe/model/observed-state.ts';
import { requireRequestedDeploy } from '#src/features/plan/model/deploy-request.ts';
import { laneDrift } from '#src/features/plan/model/lane-drift.ts';
import { intendedVersion } from '#src/features/plan/model/lane-history.ts';
import { DriftSchema, LaneDeploySchema, type LaneSettled, SiteDeploySchema } from '#src/features/plan/model/lane-moves.ts';
import { promotions } from '#src/features/plan/model/lane-promotions.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import { rejectedReference, type ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { releasesVersions, requireObservedLane, type StagingLane } from '#src/features/plan/model/release-lanes.ts';
import { NO_SITES, planSites, SiteReleaseSchema, withSites } from '#src/features/plan/model/site-plan.ts';
import { decideVersion, VersionDecision } from '#src/features/plan/model/version-decision.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';
import { NPM_RELEASE_STEPS, StepSchema } from '#src/features/steps/model/step.ts';

/**
 * The kind of a target, `npm` or `pages`, each one a member of `TargetSchema` declares.
 */
const TargetKindSchema = Schema.Union(
  Array.map(TargetSchema.members, (member) => {
    return member.fields.kind;
  }),
);

/**
 * One release a run will make: a target, by its workspace's package name and its kind, at one version, released from
 * one commit under one tag into one lane (under the dist-tag that carries the lane), through the given steps.
 */
const PlannedReleaseSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  distTag: Schema.NonEmptyString,
  kind: TargetKindSchema,
  lane: LaneNameSchema,
  prerelease: Schema.Boolean,
  steps: Schema.Array(StepSchema),
  tag: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * A planned release.
 */
export type PlannedRelease = typeof PlannedReleaseSchema.Type;

/**
 * A version of a target already made (staged, tagged and drafted) in its release lane: its workspace, version, tag and
 * lane, and whether it is a prerelease.
 */
const LaneReleaseSchema = Schema.Struct({
  lane: LaneNameSchema,
  prerelease: Schema.Boolean,
  tag: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * A lane release.
 */
export type LaneRelease = typeof LaneReleaseSchema.Type;

/**
 * The releases one run of a Project will make, derived from its configuration, observed state and event and never
 * stored: the `plan` job's JSON output, which every later stage re-plans its own slice of from fresh state. Beside
 * the releases: the versions awaiting approval (whose Deployment the run keeps `pending`), those approved on the
 * registry (whose draft GitHub Release the run publishes and whose Deployment it marks successful), those approved
 * after a newer release became their lane's intended one (`superseded`: their Deployment `inactive`, their GitHub
 * Release published without the latest badge), those rejected with a draft GitHub Release left (which the run
 * deletes), the lane deployments it makes by moving a dist-tag (`deploys`: promotions along an `after` chain into a
 * lane without approval, and a manual run's promotion or rollback), the promotions awaiting a manual run's sign-off
 * (`signOffs`, whose Deployment it keeps `pending`), the drift it corrects, the Pages sites it releases and deploys
 * (`siteReleases`, `siteDeploys`), and the notices a person should read.
 */
export const ReleasePlanSchema = Schema.Struct({
  approved: Schema.Array(LaneReleaseSchema),
  awaitingApproval: Schema.Array(LaneReleaseSchema),
  deploys: Schema.Array(LaneDeploySchema),
  drift: Schema.Array(DriftSchema),
  notices: Schema.Array(Schema.String),
  project: Schema.NonEmptyString,
  rejected: Schema.Array(LaneReleaseSchema),
  releases: Schema.Array(PlannedReleaseSchema),
  signOffs: Schema.Array(LaneDeploySchema),
  siteDeploys: Schema.Array(SiteDeploySchema),
  siteReleases: Schema.Array(SiteReleaseSchema),
  superseded: Schema.Array(LaneReleaseSchema),
});

/**
 * A release plan.
 */
export type ReleasePlan = typeof ReleasePlanSchema.Type;

/**
 * The plan of a Project that releases nothing.
 */
export const emptyPlan = (config: ReleaseConfig): ReleasePlan => {
  return {
    approved: [],
    awaitingApproval: [],
    deploys: [],
    drift: [],
    ...NO_SITES,
    project: config.name,
    rejected: [],
    releases: [],
    signOffs: [],
    superseded: [],
  };
};

/**
 * A version of an observed npm target, in a run of an observed state under a configuration.
 */
interface TargetVersion {
  readonly config: ReleaseConfig;
  /**
   * Whether it is the manifest's version, rather than an earlier one.
   */
  readonly current: boolean;
  /**
   * The version a manual run's `reject` input names, whose rejection the run's deploy job records.
   */
  readonly rejection: Option.Option<VersionReference>;
  readonly state: ObservedState;
  readonly target: ObservedNpmTarget;
}

/**
 * Whether a version counts as rejected: its rejection is recorded, or the run's `reject` input names it and the
 * registry lacks it (npm freed it on the rejection the run is about to record), so that no job of that run stages it
 * again before its deploy job has recorded the rejection. A named version the registry still holds is planned as it
 * is observed, and the deploy job refuses to record it.
 */
const countsAsRejected = ({ rejection, target }: TargetVersion, observed: ObservedVersion) => {
  const isNamedAndFreed = Option.exists(rejection, (named) => {
    return named.workspace === target.workspace && named.version === observed.version && Option.isNone(observed.registry);
  });

  return observed.rejected || isNamedAndFreed;
};

/**
 * A version of a target in the lane it is staged into.
 */
interface VersionInLane {
  readonly lane: StagingLane;
  readonly observed: ObservedVersion;
  readonly state: ObservedState;
  readonly target: ObservedNpmTarget;
}

/**
 * The release of a target's manifest version into its lane, from the run's commit, through every step of an npm
 * release.
 */
const plannedRelease = ({ lane, state, target }: VersionInLane): PlannedRelease => {
  return {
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
const laneRelease = ({ lane, observed, target }: VersionInLane): LaneRelease => {
  return {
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

  const inThisLane = Option.filter(inLane.observed.deployment, (deployment) => {
    return deployment.environment === lane.environment;
  });

  const decisions = decideVersion({
    bumped: Array.contains(inLane.state.bumped, version.target.workspace),
    config: version.config,
    current: version.current,
    intended: intendedVersion(version.target.deployments, lane),
    observed: Struct.assign(inLane.observed, {
      deployment: Option.orElse(inThisLane, () => {
        return deploymentOf(
          Array.filter(version.target.deployments, (deployment) => {
            return deployment.environment === lane.environment;
          }),
          lane.workspace,
          inLane.observed.version,
        );
      }),
      rejected: countsAsRejected(version, inLane.observed),
    }),
    workspace: version.target.workspace,
  });

  return Array.reduce(decisions, plan, (sofar, decision) => {
    return VersionDecision.$match(decision, decisionCases(inLane, sofar));
  });
};

/**
 * Adds what the plan decides about one version of a target to the plan so far: the version's lane
 * ({@link requireObservedLane}, or the notices that say why it has none), then {@link applyDecisions}.
 */
const planVersion = (version: TargetVersion) => {
  const { config, state, target } = version;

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
        return applyDecisions(
          version,
          {
            lane: found,
            observed,
            state,
            target,
          },
          plan,
        );
      },
    });
  };
};

/**
 * Adds what the plan does about one observed npm target to the plan so far: its manifest's version, then each earlier
 * version, which the newer one never waits for.
 */
const planTarget = (config: ReleaseConfig, state: ObservedState, rejection: Option.Option<VersionReference>) => {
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
  const ours = (entry: LaneSettled) => {
    return entry.workspace === workspace;
  };

  const approvals = pipe(
    Array.filter(plan.approved, ours),
    Array.sortWith((entry) => {
      return entry.version;
    }, VersionOrder),
  );

  return Array.appendAll(approvals, Array.filter(plan.deploys, ours));
};

/**
 * Adds what the plan does about one target's lanes to the plan so far: its promotions along `after` chains
 * ({@link promotions}), then the drift of every lane it settles nothing in ({@link laneDrift}).
 */
const planLanes = (config: ReleaseConfig) => {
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

/**
 * The release plan of a Project for the state observed and the event that started the run: pure, so that it is tested
 * as a table. An event that starts the `release` lanes (a push to the default branch, or a manual run there) stages
 * each npm target's untagged manifest version into its release lane and settles the versions made before (awaiting
 * approval, approved, superseded or rejected, a version the run's `reject` input names counting as rejected once the
 * registry lacks it); a manual run's `target`, `version` and `lane` inputs deploy that release
 * ({@link requireRequestedDeploy}, refused before planning where it is invalid); then every plan promotes along the
 * `after` chains and corrects every lane's drift. The Pages targets are planned alongside ({@link planSites}).
 */
export const planReleases = (config: ReleaseConfig, state: ObservedState, event: ReleaseEvent): ReleasePlan => {
  const released = releasesVersions(config, event, state.defaultBranch) ? Array.reduce(state.targets, emptyPlan(config), planTarget(config, state, rejectedReference(event))) : emptyPlan(config);

  const requested = requireRequestedDeploy(config, state, event).pipe(Result.getSuccess, Option.flatten);

  const withRequested = Struct.evolve(released, {
    deploys: Array.appendAll(Option.toArray(requested)),
  });

  return Array.reduce(state.targets, withSites(withRequested, planSites(config, state, event)), planLanes(config));
};
