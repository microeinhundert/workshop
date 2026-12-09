import { Array, Effect, Option, Struct } from 'effect';

import { recordRejectionInput } from '#src/features/approval/lib/rejection-input.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { probeNpm, publishNpm } from '#src/features/kinds/lib/npm-kind.ts';
import type { PublishOutcome } from '#src/features/kinds/model/publish-outcome.ts';
import { observedProjectPlan } from '#src/features/plan/lib/project-plan.ts';
import { isDryRun, type ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import type { PlannedRelease } from '#src/features/plan/model/release-plan.ts';
import { moveLanes } from '#src/features/steps/lib/lane-step.ts';
import { deleteDrafts } from '#src/features/steps/lib/rejection-sweep.ts';
import { artifactFor, deployStep, followersToCome, publishedReleases, type ReleasedProject, settleMade, siblingConfigs, tagAndDraft } from '#src/features/steps/lib/release-stages.ts';
import { awaitSiteSignOffs, releaseSites } from '#src/features/steps/lib/site-jobs.ts';
import type { Artifact, BuiltArtifact } from '#src/features/steps/model/artifact.ts';
import { type JobScope, scopedPlan, type StageRun } from '#src/features/steps/model/job-scope.ts';
import { type ReleaseOutcome, runSummary } from '#src/features/steps/model/run-summary.ts';
import { Npm } from '#src/shared/api/npm.ts';
import { Runner } from '#src/shared/api/runner.ts';

/**
 * Runs one effect per planned release, in order.
 */
const eachRelease = <Value, Failure, Requirements>(releases: readonly PlannedRelease[], step: (release: PlannedRelease) => Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.forEach(releases, step, {
    concurrency: 1,
  });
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
 * The `publish` job of a target × lane: observes and plans the Project afresh, then runs the `Publish` step of each
 * planned release in the job's scope. Its probe comes first, so a version the registry already holds (a rerun, a stale
 * matrix) is done when it is the artifact's tarball (or published from the released commit); one it lacks is staged
 * from the artifact the build job made, refusing one that is missing or built from another commit, and a dry run
 * rehearses it with `npm publish --dry-run` instead. Returns the artifacts it staged, which the workflow attests. The
 * reusable workflow runs it inside the target × lane's concurrency group, with the job's OIDC token and npm secret.
 */
export const publishJob = Effect.fn('publishJob')(function* ({ configFlag, event }: StageRun, artifacts: readonly BuiltArtifact[], scope: JobScope) {
  const { config, plan } = yield* observedProjectPlan(configFlag, event);

  const published = yield* eachRelease(scopedPlan(plan, scope).releases, (release) => {
    return probeNpm(config, release, runBuild(artifacts, release)).pipe(
      Effect.as(Option.none<Artifact>()),
      Effect.catchTag('PublishMissing', () => {
        return Effect.flatMap(artifactFor(artifacts, release), stageOrRehearse(config, event, release));
      }),
    );
  });

  return Array.getSomes(published);
});

/**
 * What follows a release's `Publish` in the release job: its `Tag` and `GitHubRelease` from its artifact, or for a
 * version npm freed on a rejection the deletion of any draft left on its tag, which needs no artifact.
 */
const tagOrSweep = (project: ReleasedProject, artifacts: readonly BuiltArtifact[], release: PlannedRelease) => {
  return (publish: PublishOutcome) => {
    if (publish !== 'refused') {
      return Effect.flatMap(artifactFor(artifacts, release), (artifact) => {
        return tagAndDraft(project, release, artifact);
      });
    }

    return deleteDrafts(release);
  };
};

/**
 * The `Tag` and `GitHubRelease` steps of a planned release after its `Publish`, which the job reads back first rather
 * than writes: a version npm freed on a rejection loses any draft left on its tag instead, and asks for no artifact.
 */
const releaseAfterPublish = Effect.fn('releaseAfterPublish')(function* (project: ReleasedProject, artifacts: readonly BuiltArtifact[], release: PlannedRelease) {
  const publish: PublishOutcome = yield* probeNpm(project.config, release, runBuild(artifacts, release));

  yield* tagOrSweep(project, artifacts, release)(publish);

  const outcome: ReleaseOutcome = {
    publish,
    release,
  };

  return outcome;
});

/**
 * Writes that a job of a dry run did nothing.
 */
const dryRunNotice = Effect.fn('dryRunNotice')(function* (job: string) {
  const runner = yield* Runner;

  yield* runner.notice(`A dry run writes nothing: the ${job} job did nothing.`);
});

/**
 * The `release` job: records the rejection a manual run's `reject` input names, observes and plans the Project afresh,
 * then runs the `Tag` and `GitHubRelease` steps of each planned release the publish jobs staged and of each Pages site
 * it releases ({@link releaseSites}), and writes the run's summary. A dry run does nothing.
 */
export const releaseJob = Effect.fn('releaseJob')(function* ({ configFlag, event }: StageRun, artifacts: readonly BuiltArtifact[]) {
  if (isDryRun(event)) {
    return yield* dryRunNotice('release');
  }

  const runner = yield* Runner;
  yield* recordRejectionInput(configFlag, event);
  const project = yield* observedProjectPlan(configFlag, event);
  const siblings = yield* siblingConfigs(project);

  const outcomes = yield* eachRelease(project.plan.releases, (release) => {
    return releaseAfterPublish(project, artifacts, release);
  });

  yield* releaseSites(project, artifacts);

  const following = followersToCome(siblings, publishedReleases(project.plan, outcomes));

  yield* runner.summary(
    runSummary(configFlag, project.plan, {
      followers: following,
      outcomes,
      sites: project.plan.siteReleases,
    }),
  );
});

/**
 * The `deploy` job of a target × lane: observes and plans the Project afresh, then runs the `Deploy` step of each
 * planned release in its scope still unsettled, settles the versions made before (awaiting approval, approved,
 * superseded or rejected), moves the lanes (promotions, a manual run's deployment, sign-offs awaited, drift
 * corrected) and records each Pages site awaiting its sign-off. The reusable workflow runs it inside the target ×
 * lane's concurrency group. A dry run does nothing.
 */
export const deployJob = Effect.fn('deployJob')(function* ({ configFlag, event }: StageRun, scope: JobScope) {
  if (isDryRun(event)) {
    return yield* dryRunNotice('deploy');
  }

  const { config, plan } = yield* observedProjectPlan(configFlag, event);
  const scoped = scopedPlan(plan, scope);

  yield* eachRelease(scoped.releases, (release) => {
    return Effect.flatMap(probeNpm(config, release, Option.none()), (publish) => {
      if (publish !== 'refused') {
        return deployStep(config, release, publish);
      }

      return Effect.void;
    });
  });

  yield* settleMade(config, scoped);
  yield* moveLanes(config, scoped);
  yield* awaitSiteSignOffs(config, scoped.siteDeploys);
});
