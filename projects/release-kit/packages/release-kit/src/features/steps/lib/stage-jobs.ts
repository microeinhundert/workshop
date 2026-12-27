import { Array, Cause, Effect, Exit, Function, Option, Predicate, Result, Struct } from 'effect';

import { recordRejectionInput } from '#src/features/approval/lib/rejection-input.ts';
import { type LoadedConfig, loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { probeNpm, publishNpm } from '#src/features/kinds/lib/npm-kind.ts';
import type { PublishOutcome } from '#src/features/kinds/model/publish-outcome.ts';
import { observedPlanOf, observedProjectPlan } from '#src/features/plan/lib/project-plan.ts';
import { isDryRun, type ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { emptyPlan, type LaneRelease, type PlannedRelease, type ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { dryRunNotice } from '#src/features/steps/lib/dry-run.ts';
import { builtFiles, releaseFiles, withoutRefused } from '#src/features/steps/lib/files-release.ts';
import { failWithFirst, settleFiles } from '#src/features/steps/lib/files-settlement.ts';
import { deployStep } from '#src/features/steps/lib/npm-approval-step.ts';
import { moveLanes } from '#src/features/steps/lib/npm-lane-step.ts';
import { deleteDrafts } from '#src/features/steps/lib/release-drafts.ts';
import { followersOf, type ReleasedProject, settleMade, tagAndDraft } from '#src/features/steps/lib/release-stages.ts';
import { awaitSiteSignOffs, publishSitesWithFiles, releaseSites } from '#src/features/steps/lib/site-jobs.ts';
import { type Artifact, type BuiltArtifact, requireBuiltArtifact } from '#src/features/steps/model/artifact.ts';
import { type JobScope, scopedPlan, type StageRun } from '#src/features/steps/model/job-scope.ts';
import { type DeployReport, deploySummary, type ReleaseOutcome, runSummary } from '#src/features/steps/model/run-summary.ts';
import { Npm } from '#src/shared/api/npm.ts';
import { Runner } from '#src/shared/api/runner.ts';
import type { RunnerWriteFailed } from '#src/shared/model/runner-failures.ts';

/**
 * Runs one effect per planned release, in order.
 */
const eachRelease = <Value, Failure, Requirements>(releases: readonly PlannedRelease[], step: (release: PlannedRelease) => Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.forEach(releases, step, {
    concurrency: 1,
  });
};

/**
 * The npm artifact the build job made for a planned release (`requireBuiltArtifact`), refused where it is missing or
 * was built from another commit than the one the run releases.
 */
const artifactFor = (artifacts: readonly BuiltArtifact[], release: PlannedRelease) => {
  return Effect.fromResult(requireBuiltArtifact(artifacts, 'npm', release));
};

/**
 * The run's build of a planned release as the probe reads it: the tarball of its artifact, failing where the build
 * job made none or made it from another commit, since npm records a staged version's tarball, not its commit.
 */
const runBuild = (artifacts: readonly BuiltArtifact[], release: PlannedRelease) => {
  return Option.some(Effect.map(artifactFor(artifacts, release), Struct.get('tarball')));
};

/**
 * A dry run's `Publish` step: `npm publish --dry-run` of the release's artifact under its dist-tag, writing nothing.
 */
const rehearsePublish = Effect.fn('rehearsePublish')(function* (release: PlannedRelease, artifact: Artifact) {
  const npm = yield* Npm;

  yield* npm.publishDryRun(artifact.tarball, release.distTag);
});

/**
 * The `Publish` step of a release the registry lacks, from its artifact: staged, or in a dry run rehearsed with
 * `npm publish --dry-run`. The artifact where the step staged it, for the workflow to attest.
 */
const stageOrRehearse = (config: ReleaseConfig, event: ReleaseEvent, release: PlannedRelease) => {
  return (artifact: Artifact) => {
    if (isDryRun(event)) {
      return Effect.as(rehearsePublish(release, artifact), Option.none<Artifact>());
    }

    return Effect.as(publishNpm(config, release, artifact), Option.some(artifact));
  };
};

/**
 * What a publish job finds of a planned release before it writes: the artifact to stage it from, none where the
 * registry already holds the version (a rerun, a stale matrix) as the artifact's tarball or published from the released
 * commit. Fails where the registry lacks the version and the build job made no artifact of it, or made it from another
 * commit.
 */
const artifactToStage = (config: ReleaseConfig, artifacts: readonly BuiltArtifact[], release: PlannedRelease) => {
  return probeNpm(config, release, runBuild(artifacts, release)).pipe(
    Effect.as(Option.none<Artifact>()),
    Effect.catchTag('PublishMissing', () => {
      return Effect.asSome(artifactFor(artifacts, release));
    }),
  );
};

/**
 * The `publish` job of a target × lane: observes and plans the Project afresh, then runs the `Publish` step of each
 * planned release in the job's scope. The probes of every release come before the first write, so a missing or
 * mismatched artifact of any of them fails the job with nothing staged: a version the registry already holds (a rerun,
 * a stale matrix) is done when it is the artifact's tarball (or published from the released commit); one it lacks is
 * staged from the artifact the build job made, and a dry run rehearses it with `npm publish --dry-run` instead. Returns
 * the artifacts it staged, which the workflow attests. The reusable workflow runs it inside the target × lane's
 * concurrency group, with the job's OIDC token and npm secret.
 */
export const publishJob = Effect.fn('publishJob')(function* ({ configFlag, event }: StageRun, artifacts: readonly BuiltArtifact[], scope: JobScope) {
  const { config, plan } = yield* observedProjectPlan(configFlag, event);

  const found = yield* eachRelease(scopedPlan(plan, scope).releases, (release) => {
    return Effect.map(artifactToStage(config, artifacts, release), (artifact) => {
      return {
        artifact,
        release,
      };
    });
  });

  const published = yield* Effect.forEach(
    found,
    ({ artifact, release }) => {
      return Option.match(artifact, {
        onNone: Function.constant(Effect.succeedNone),
        onSome: stageOrRehearse(config, event, release),
      });
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(published);
});

/**
 * What the release job finds of a planned release before it writes: how its `Publish` reads back, and the artifact its
 * `Tag` and `GitHubRelease` are made from, none for a version npm freed on a rejection, which needs none. Fails where
 * the build job made no artifact of a version it tags, or made it from another commit.
 */
const readBack = Effect.fn('readBack')(function* (config: ReleaseConfig, artifacts: readonly BuiltArtifact[], release: PlannedRelease) {
  const publish: PublishOutcome = yield* probeNpm(config, release, runBuild(artifacts, release));

  if (publish !== 'refused') {
    const artifact = yield* artifactFor(artifacts, release);

    return {
      artifact: Option.some(artifact),
      publish,
      release,
    };
  }

  return {
    artifact: Option.none<Artifact>(),
    publish,
    release,
  };
});

/**
 * The `Tag` and `GitHubRelease` steps of a planned release from its artifact; a version npm freed on a rejection has
 * none, and loses any draft left on its tag instead.
 */
const tagOrSweep = (project: ReleasedProject, release: PlannedRelease, artifact: Option.Option<Artifact>) => {
  return Option.match(artifact, {
    onNone: () => {
      return deleteDrafts(release);
    },
    onSome: (built) => {
      return tagAndDraft(project, release, built);
    },
  });
};

/**
 * The releases a release job found published on npm by the time it read their `Publish` back.
 */
const publishedOutcomes = (outcomes: readonly ReleaseOutcome[]) => {
  return Array.filterMap(outcomes, ({ publish, release }) => {
    if (publish !== 'published') {
      return Result.failVoid;
    }

    return Result.succeed<LaneRelease>(release);
  });
};

/**
 * The Project a job releases, with the plan of its run.
 */
interface PlannedProject extends ReleasedProject {
  readonly plan: ReleasePlan;
}

/**
 * What the release job finds before its first write: how each planned release's `Publish` reads back, with its artifact
 * ({@link readBack}), the files built for each release of files ({@link builtFiles}; none of a version npm freed,
 * {@link withoutRefused}) and the followers of the releases found published ({@link followersOf}). A missing or
 * mismatched artifact fails the job with nothing tagged.
 */
const readiedReleases = Effect.fn('readiedReleases')(function* (project: PlannedProject, artifacts: readonly BuiltArtifact[]) {
  const { config, plan } = project;

  const outcomes = yield* eachRelease(plan.releases, (release) => {
    return readBack(config, artifacts, release);
  });

  const built = yield* builtFiles(artifacts, withoutRefused(plan.fileReleases, outcomes));
  const followers = yield* followersOf(project, publishedOutcomes(outcomes));

  return {
    built,
    followers,
    outcomes,
  };
});

/**
 * The `release` job: observes and plans the Project afresh, finds all it needs of each release
 * ({@link readiedReleases}), then runs the `Tag` and `GitHubRelease` steps of each release the publish jobs staged, of
 * each Pages site it releases ({@link releaseSites}) and of each release of files ({@link releaseFiles}), publishes the
 * sites that files are released with ({@link publishSitesWithFiles}), and writes its summary. The target of another
 * kind comes first, so that the files join the draft it made. A dry run does nothing.
 */
export const releaseJob = Effect.fn('releaseJob')(function* ({ configFlag, event }: StageRun, artifacts: readonly BuiltArtifact[]) {
  if (isDryRun(event)) {
    return yield* dryRunNotice('release');
  }

  const runner = yield* Runner;
  const project = yield* observedProjectPlan(configFlag, event);
  const { built, followers, outcomes } = yield* readiedReleases(project, artifacts);

  yield* Effect.forEach(
    outcomes,
    ({ artifact, release }) => {
      return tagOrSweep(project, release, artifact);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* releaseSites(project, artifacts);
  const files = yield* releaseFiles(project, built);
  yield* publishSitesWithFiles(project);

  yield* runner.summary(
    runSummary(configFlag, project.plan, {
      config: project.config,
      files,
      followers,
      outcomes,
      sites: project.plan.siteReleases,
    }),
  );
});

/**
 * The `Deploy` step of a planned release still unsettled, none for a version npm freed on a rejection, and how its
 * `Publish` read back.
 */
const settleRelease = Effect.fn('settleRelease')(function* (config: ReleaseConfig, release: PlannedRelease) {
  const publish = yield* probeNpm(config, release, Option.none());

  if (publish !== 'refused') {
    yield* deployStep(config, release, publish);
  }

  const outcome: ReleaseOutcome = {
    publish,
    release,
  };

  return outcome;
});

/**
 * The deploy job's steps for the part of the plan in its scope: the `Deploy` step of each planned release still
 * unsettled ({@link settleRelease}), the versions made before settled (awaiting approval, approved, superseded or
 * rejected), the lanes moved (promotions, a manual run's deployment, sign-offs awaited, drift corrected), each Pages
 * site awaiting its sign-off recorded, and the versions of files settled ({@link settleFiles}), with whose outcome it
 * answers.
 */
const settleScope = Effect.fn('settleScope')(function* (config: ReleaseConfig, scoped: ReleasePlan) {
  const outcomes = yield* eachRelease(scoped.releases, (release) => {
    return settleRelease(config, release);
  });

  yield* settleMade(config, scoped);
  yield* moveLanes(config, scoped);
  yield* awaitSiteSignOffs(config, scoped.siteDeploys);

  return yield* settleFiles(
    config,
    Struct.assign(scoped, {
      fileReleases: withoutRefused(scoped.fileReleases, outcomes),
    }),
  );
});

/**
 * Writes a deploy job's summary of what it settled ({@link deploySummary}), nothing where it settled nothing.
 */
const reportDeploys = (configFlag: string, scoped: ReleasePlan, report: DeployReport): Effect.Effect<void, RunnerWriteFailed, Runner> => {
  return Option.match(deploySummary(configFlag, scoped, report), {
    onNone: Function.constant(Effect.void),
    onSome: (summary) => {
      return Runner.use((runner) => {
        return runner.summary(summary);
      });
    },
  });
};

/**
 * The part of the Project's plan in a deploy job's scope, observed and planned afresh and then settled
 * ({@link settleScope}), with the versions of files and the followers of the releases it published.
 */
const settledScope = Effect.fn('settledScope')(function* (loaded: LoadedConfig, event: ReleaseEvent, scope: JobScope) {
  const project = yield* observedPlanOf(loaded, event);
  const scoped = scopedPlan(project.plan, scope);
  const followers = yield* followersOf(project, scoped.approved);

  const files = yield* settleScope(project.config, scoped);

  return {
    files,
    followers,
    scoped,
  };
});

/**
 * The summary of a deploy job that ends with a failure of its own ({@link reportDeploys}): where it cannot be written
 * either (the write fails or dies), its cause is logged and dropped, so the job keeps the cause it ends with.
 */
const reportFailedDeploys = Effect.fn('reportFailedDeploys')(function* (configFlag: string, scoped: ReleasePlan, report: DeployReport) {
  const written = yield* Effect.exit(reportDeploys(configFlag, scoped, report));

  if (Exit.isFailure(written)) {
    yield* Effect.logWarning('deploy_summary_unwritten').pipe(
      Effect.annotateLogs({
        failure: Option.match(Exit.findErrorOption(written), {
          onNone: Function.constant('defect'),
          onSome: Struct.get('_tag'),
        }),
      }),
    );
  }
});

/**
 * The `deploy` job of a target × lane: records the rejection a manual run's `reject` input names where it is of the
 * job's target and lane ({@link recordRejectionInput}), observes and plans the Project afresh (its configuration loaded
 * once for both), then runs the `Deploy` steps of the part of the plan in its scope ({@link settleScope}); it ends with
 * its summary of what it recorded and settled, where it did anything, and a job that fails or dies after it recorded a
 * rejection still says so ({@link reportFailedDeploys}), as one that settled some versions of files and failed at
 * others says what it settled ({@link failWithFirst}); a job that is only cut off (cancelled) writes nothing more, and
 * its rerun, which finds the rejection recorded, says it. The reusable workflow runs it inside the target × lane's
 * concurrency group. A dry run does nothing.
 */
export const deployJob = Effect.fn('deployJob')(function* (run: StageRun, scope: JobScope) {
  if (isDryRun(run.event)) {
    return yield* dryRunNotice('deploy');
  }

  const loaded = yield* loadReleaseConfig(run.configFlag);
  const rejection = yield* recordRejectionInput(loaded.config, run, scope);

  const { files, followers, scoped } = yield* settledScope(loaded, run.event, scope).pipe(
    Effect.tapCauseIf(Predicate.not(Cause.hasInterruptsOnly), () => {
      return reportFailedDeploys(run.configFlag, emptyPlan(loaded.config), {
        files: [],
        followers: [],
        rejection,
      });
    }),
  );

  const settled = Struct.assign(scoped, {
    rejectedFiles: files.swept,
    waitingFiles: files.waiting,
  });

  const report = Array.isReadonlyArrayEmpty(files.failures) ? reportDeploys : reportFailedDeploys;

  yield* report(run.configFlag, settled, {
    files: files.published,
    followers,
    rejection,
  });

  yield* failWithFirst(files.failures);
});
