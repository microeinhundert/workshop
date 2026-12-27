import { Array, Effect, Function, Option } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { probeNpm, publishNpm } from '#src/features/kinds/lib/npm-kind.ts';
import { observedProjectPlan } from '#src/features/plan/lib/project-plan.ts';
import { isDryRun, type ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import type { PlannedRelease } from '#src/features/plan/model/release-plan.ts';
import { artifactFor, eachRelease, runBuild } from '#src/features/steps/lib/planned-releases.ts';
import type { BuiltArtifact, NpmArtifact } from '#src/features/steps/model/artifact.ts';
import { type JobScope, scopedPlan, type StageRun } from '#src/features/steps/model/job-scope.ts';
import { Npm } from '#src/shared/api/npm.ts';

/**
 * A dry run's `Publish` step: `npm publish --dry-run` of the release's artifact under its dist-tag, writing nothing.
 */
const rehearsePublish = Effect.fn('rehearsePublish')(function* (release: PlannedRelease, artifact: NpmArtifact) {
  const npm = yield* Npm;

  yield* npm.publishDryRun(artifact.tarball, release.distTag);
});

/**
 * The `Publish` step of a release the registry lacks, from its artifact: staged, or in a dry run rehearsed with
 * `npm publish --dry-run`. The artifact where the step staged it, for the workflow to attest.
 */
const stageOrRehearse = (config: ReleaseConfig, event: ReleaseEvent, release: PlannedRelease) => {
  return (artifact: NpmArtifact) => {
    if (isDryRun(event)) {
      return Effect.as(rehearsePublish(release, artifact), Option.none<NpmArtifact>());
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
    Effect.as(Option.none<NpmArtifact>()),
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
