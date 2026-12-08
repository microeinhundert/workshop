import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { ConfigProvider, Effect, Option } from 'effect';

import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { readArtifacts, writeArtifact } from '#src/features/steps/api/artifact-files.ts';
import { buildStage } from '#src/features/steps/lib/release-stages.ts';
import { deployJob, publishJob, releaseJob } from '#src/features/steps/lib/stage-jobs.ts';
import type { Artifact } from '#src/features/steps/model/artifact.ts';
import type { JobScope, StageRun } from '#src/features/steps/model/job-scope.ts';
import { type FakeWorld, runExit } from '#tests/helpers/fake-world.ts';
import { jobEnv, startRun } from '#tests/helpers/release-scenario.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * The scope of a job that is no matrix entry: every target and lane.
 */
export const EVERY_TARGET: JobScope = {
  lane: Option.none(),
  target: Option.none(),
};

/**
 * Runs an effect as one job of a run against the world: every platform service is the world's fake, in a GitHub
 * Actions job of `acme/widgets` in the run.
 */
export const inJob = (world: FakeWorld, run: string) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return effect.pipe(inWorld(world, run), Effect.provideService(ConfigProvider.ConfigProvider, jobEnv(run)));
  };
};

/**
 * Writes each artifact a build made into the folder the reusable workflow uploads.
 */
export const writeArtifacts = (out: string, artifacts: readonly Artifact[]) => {
  return Effect.forEach(
    artifacts,
    (artifact) => {
      return writeArtifact(out, artifact);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * The build job: builds the plan's releases and writes each artifact with its `artifact.json` into the folder the
 * reusable workflow uploads.
 */
const buildJob = Effect.fn('buildJob')(function* (configFile: string, event: ReleaseEvent, out: string) {
  const artifacts = yield* buildStage(configFile, event);

  yield* writeArtifacts(out, artifacts);
});

/**
 * The jobs of a run after the build, each reading the artifacts downloaded from the build: publish and deploy inside
 * the target's concurrency group, the GitHub Release between them.
 */
const laterJobs = Effect.fn('laterJobs')(function* (world: FakeWorld, run: StageRun, out: string) {
  const downloaded = yield* readArtifacts(out);

  yield* world.group.withPermits(1)(publishJob(run, downloaded, EVERY_TARGET));
  yield* releaseJob(run, downloaded);
  yield* world.group.withPermits(1)(deployJob(run, EVERY_TARGET));
});

/**
 * One run of the reusable workflow as separate jobs, for an event against the world: the build job writes the
 * artifacts into a folder, which the publish, release and deploy jobs read back, as `actions/upload-artifact` and
 * `actions/download-artifact` hand them over. Its exit, interrupted where the world cut it off.
 */
export const jobsRunOn = (event: ReleaseEvent) => {
  return Effect.fnUntraced(function* (world: FakeWorld, configFile: string, run: string) {
    const out = yield* temporaryDirectory({}).pipe(Effect.orDie);

    yield* startRun(world, run);

    const jobs = Effect.andThen(
      buildJob(configFile, event, out),
      laterJobs(
        world,
        {
          configFlag: configFile,
          event,
        },
        out,
      ),
    );

    return yield* jobs.pipe(inJob(world, run), runExit(world));
  });
};
