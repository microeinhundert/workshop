import { Array, Option, pipe, Result, Schema, Struct } from 'effect';

import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import { LaneNameSchema, type ReleaseConfig, TargetSchema } from '#src/features/config/model/release-config.ts';
import { laneEnvironment } from '#src/features/observe/model/deployments.ts';
import type { ObservedNpmTarget, ObservedState, ObservedVersion } from '#src/features/observe/model/observed-state.ts';
import { requireRequestedDeploy } from '#src/features/plan/model/deploy-request.ts';
import { planFiles, withFiles } from '#src/features/plan/model/file-plan.ts';
import { FilePublicationSchema, FileRejectionSchema, FileReleaseSchema, NO_FILES, WaitingFilesSchema } from '#src/features/plan/model/file-work.ts';
import { laneDrift } from '#src/features/plan/model/lane-drift.ts';
import { intendedVersion } from '#src/features/plan/model/lane-history.ts';
import { DriftSchema, LaneDeploySchema, type LaneSettled, SiteDeploySchema } from '#src/features/plan/model/lane-moves.ts';
import { promotions } from '#src/features/plan/model/lane-promotions.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import { rejectedReference, type ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { releasesVersions, requireObservedLane, type StagingLane } from '#src/features/plan/model/release-lanes.ts';
import { filesFact } from '#src/features/plan/model/removed-files.ts';
import { NO_SITES, planSites, SiteReleaseSchema, withSites } from '#src/features/plan/model/site-plan.ts';
import { countingRejection, deployedIn, type TargetVersion } from '#src/features/plan/model/target-version.ts';
import { decideVersion, VersionDecision } from '#src/features/plan/model/version-decision.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';
import { NPM_RELEASE_STEPS, StepSchema } from '#src/features/steps/model/step.ts';

/**
 * The kind of a target, `files`, `npm` or `pages`, each one a member of `TargetSchema` declares.
 */
const TargetKindSchema = Schema.Union(
  Array.map(TargetSchema.members, (member) => {
    return member.fields.kind;
  }),
);

/**
 * One release a run will make: a target, by its workspace's package name and its kind, at one version, released from
 * one commit under one tag into one lane (under the dist-tag that carries the lane), through the given steps.
 * `withFiles` is given where files are released with it, whose gate alone then publishes its draft ({@link filesFact}).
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
  withFiles: Schema.Literal(true).pipe(Schema.optionalKey),
  workspace: Schema.NonEmptyString,
});

/**
 * A planned release.
 */
export type PlannedRelease = typeof PlannedReleaseSchema.Type;

/**
 * A version of a target already made (staged, tagged and drafted) in its release lane: its workspace, version, tag and
 * lane, whether it is a prerelease, and `withFiles` where files are released with it.
 */
const LaneReleaseSchema = Schema.Struct(Struct.pick(PlannedReleaseSchema.fields, ['lane', 'prerelease', 'tag', 'version', 'withFiles', 'workspace']));

/**
 * A lane release.
 */
export type LaneRelease = typeof LaneReleaseSchema.Type;

/**
 * The releases one run of a Project will make, derived from its configuration, observed state and event and never
 * stored: the `plan` job's JSON output, which every later stage re-plans its own slice of from fresh state. Beside the
 * releases: the versions awaiting approval (whose Deployment the run keeps `pending`), those approved on the registry
 * (whose draft GitHub Release the run publishes and whose Deployment it marks successful), those approved after a newer
 * release became their lane's intended one (`superseded`: their Deployment `inactive`, their GitHub Release published
 * without the latest badge), those rejected with a draft GitHub Release left (which the run deletes), the lane
 * deployments it makes by moving a dist-tag (`deploys`: promotions along an `after` chain into a lane without approval,
 * and a manual run's promotion or rollback), the promotions awaiting a manual run's sign-off (`signOffs`, whose
 * Deployment it keeps `pending`), the drift it corrects, the versions of `files` targets it releases, the complete
 * drafts of them it publishes, those of rejected ones it deletes and the versions that wait for a person's files
 * (`fileReleases`, `filePublications`, `rejectedFiles`, `waitingFiles`), the Pages sites it releases and deploys
 * (`siteReleases`, `siteDeploys`), and the notices a person should read.
 */
export const ReleasePlanSchema = Schema.Struct({
  approved: Schema.Array(LaneReleaseSchema),
  awaitingApproval: Schema.Array(LaneReleaseSchema),
  deploys: Schema.Array(LaneDeploySchema),
  drift: Schema.Array(DriftSchema),
  filePublications: Schema.Array(FilePublicationSchema),
  fileReleases: Schema.Array(FileReleaseSchema),
  notices: Schema.Array(Schema.String),
  project: Schema.NonEmptyString,
  rejected: Schema.Array(LaneReleaseSchema),
  rejectedFiles: Schema.Array(FileRejectionSchema),
  releases: Schema.Array(PlannedReleaseSchema),
  signOffs: Schema.Array(LaneDeploySchema),
  siteDeploys: Schema.Array(SiteDeploySchema),
  siteReleases: Schema.Array(SiteReleaseSchema),
  superseded: Schema.Array(LaneReleaseSchema),
  waitingFiles: Schema.Array(WaitingFilesSchema),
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
    ...NO_FILES,
    ...NO_SITES,
    project: config.name,
    rejected: [],
    releases: [],
    signOffs: [],
    superseded: [],
  };
};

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
 * `after` chains and corrects every lane's drift. The Pages and `files` targets are planned alongside
 * ({@link planSites}, {@link planFiles}).
 */
export const planReleases = (config: ReleaseConfig, state: ObservedState, event: ReleaseEvent): ReleasePlan => {
  const released = releasesVersions(config, event, state.defaultBranch) ? Array.reduce(state.targets, emptyPlan(config), planTarget(config, state, rejectedReference(event))) : emptyPlan(config);

  const requested = requireRequestedDeploy(config, state, event).pipe(Result.getSuccess, Option.flatten);

  const withRequested = Struct.evolve(released, {
    deploys: Array.appendAll(Option.toArray(requested)),
  });

  const withOthers = withFiles(withSites(withRequested, planSites(config, state, event)), planFiles(config, state, event));

  return Array.reduce(state.targets, withOthers, planLanes(config));
};
