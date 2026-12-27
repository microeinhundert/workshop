import { Array, Effect, Option, Result } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { probeNpm } from '#src/features/kinds/lib/npm-kind.ts';
import type { PublishOutcome } from '#src/features/kinds/model/publish-outcome.ts';
import { observedProjectPlan } from '#src/features/plan/lib/project-plan.ts';
import { isDryRun } from '#src/features/plan/model/release-event.ts';
import type { LaneRelease, PlannedRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { dryRunNotice } from '#src/features/steps/lib/dry-run.ts';
import { builtFiles, releaseFiles, withoutRefused } from '#src/features/steps/lib/files-release.ts';
import { artifactFor, eachRelease, runBuild } from '#src/features/steps/lib/planned-releases.ts';
import { deleteDrafts } from '#src/features/steps/lib/release-drafts.ts';
import { followersOf, type ReleasedProject, tagAndDraft } from '#src/features/steps/lib/release-stages.ts';
import { publishSitesWithFiles, releaseSites } from '#src/features/steps/lib/site-jobs.ts';
import type { BuiltArtifact, NpmArtifact } from '#src/features/steps/model/artifact.ts';
import type { StageRun } from '#src/features/steps/model/job-scope.ts';
import { type ReleaseOutcome, runSummary } from '#src/features/steps/model/run-summary.ts';
import { Runner } from '#src/shared/api/runner.ts';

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
    artifact: Option.none<NpmArtifact>(),
    publish,
    release,
  };
});

/**
 * The `Tag` and `GitHubRelease` steps of a planned release from its artifact; a version npm freed on a rejection has
 * none, and loses any draft left on its tag instead.
 */
const tagOrSweep = (project: ReleasedProject, release: PlannedRelease, artifact: Option.Option<NpmArtifact>) => {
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
