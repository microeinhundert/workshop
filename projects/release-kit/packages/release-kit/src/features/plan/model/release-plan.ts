import { Array, Option, Result, Schema, Struct } from 'effect';

import { LaneNameSchema, type ReleaseConfig, TargetSchema } from '#src/features/config/model/release-config.ts';
import type { ObservedState } from '#src/features/observe/model/observed-state.ts';
import { requireRequestedDeploy } from '#src/features/plan/model/deploy-request.ts';
import { FilePublicationSchema, FileRejectionSchema, FileReleaseSchema, NO_FILES, WaitingFilesSchema } from '#src/features/plan/model/files-plan.ts';
import { planFiles, withFiles } from '#src/features/plan/model/files-planner.ts';
import { DriftSchema, LaneDeploySchema } from '#src/features/plan/model/npm-lane-moves.ts';
import { planNpmLanes, planNpmVersions } from '#src/features/plan/model/npm-planner.ts';
import { rejectedReference, type ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { releasesVersions } from '#src/features/plan/model/release-lanes.ts';
import { SiteDeploySchema } from '#src/features/plan/model/site-deploy.ts';
import { NO_SITES, planSites, SiteReleaseSchema, withSites } from '#src/features/plan/model/site-plan.ts';
import { StepSchema } from '#src/features/steps/model/step.ts';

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
 * `withFiles` is given where files are released with it, whose gate alone then publishes its draft (`filesFact`).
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
 * The release plan of a Project for the state observed and the event that started the run: pure, so that it is tested
 * as a table. An event that starts the `release` lanes (a push to the default branch, or a manual run there) stages
 * each npm target's untagged manifest version into its release lane and settles the versions made before (awaiting
 * approval, approved, superseded or rejected, a version the run's `reject` input names counting as rejected once the
 * registry lacks it; {@link planNpmVersions}); a manual run's `target`, `version` and `lane` inputs deploy that release
 * ({@link requireRequestedDeploy}, refused before planning where it is invalid); then every plan promotes along the
 * `after` chains and corrects every lane's drift ({@link planNpmLanes}). The Pages and `files` targets are planned
 * alongside ({@link planSites}, {@link planFiles}).
 */
export const planReleases = (config: ReleaseConfig, state: ObservedState, event: ReleaseEvent): ReleasePlan => {
  const released = releasesVersions(config, event, state.defaultBranch) ? Array.reduce(state.targets, emptyPlan(config), planNpmVersions(config, state, rejectedReference(event))) : emptyPlan(config);

  const requested = requireRequestedDeploy(config, state, event).pipe(Result.getSuccess, Option.flatten);

  const withRequested = Struct.evolve(released, {
    deploys: Array.appendAll(Option.toArray(requested)),
  });

  const withOthers = withFiles(withSites(withRequested, planSites(config, state, event)), planFiles(config, state, event));

  return Array.reduce(state.targets, withOthers, planNpmLanes(config));
};
