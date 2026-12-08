import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, ConfigProvider, Effect, Option, Predicate, Struct } from 'effect';

import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { readArtifacts, writeArtifact } from '#src/features/steps/api/artifact-files.ts';
import { buildJob } from '#src/features/steps/lib/job-runs.ts';
import { deployJob, publishJob, releaseJob } from '#src/features/steps/lib/stage-jobs.ts';
import type { Artifact } from '#src/features/steps/model/artifact.ts';
import type { JobScope, StageRun } from '#src/features/steps/model/job-scope.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import { type FakeWorld, runExit } from '#tests/helpers/fake-world.ts';
import { jobEnv, startRun } from '#tests/helpers/release-scenario.ts';
import { inWorld, type PortOverrides, withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * The scope of a job that is no matrix entry: every target and lane.
 */
export const EVERY_TARGET: JobScope = {
  lane: Option.none(),
  target: Option.none(),
};

/**
 * Runs an effect as one job of a run against the world: every platform service is the world's fake, in a GitHub
 * Actions job of `acme/widgets` in the run, with the case's replacements of the platforms' operations.
 */
export const inJob = (world: FakeWorld, run: string, overrides: PortOverrides = {}) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return effect.pipe(inWorld(world, run, overrides), Effect.provideService(ConfigProvider.ConfigProvider, jobEnv(run)));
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
 * Where a run's jobs hand the artifacts over, and what the jobs whose token only reads see of the platforms.
 */
interface JobFolders {
  readonly out: string;
  readonly readOnly: PortOverrides;
}

/**
 * The jobs of a run after the build, each reading the artifacts downloaded from the build: publish and deploy inside
 * the target's concurrency group, the GitHub Release between them. The publish job sees the platforms through the
 * read-only jobs' replacements.
 */
const laterJobs = Effect.fn('laterJobs')(function* (world: FakeWorld, run: StageRun, { out, readOnly }: JobFolders) {
  const downloaded = yield* readArtifacts(out);

  yield* world.group.withPermits(1)(publishJob(run, downloaded, EVERY_TARGET).pipe(withWorldPlatforms(world, readOnly)));
  yield* releaseJob(run, downloaded);
  yield* world.group.withPermits(1)(deployJob(run, EVERY_TARGET));
});

/**
 * One run of the reusable workflow as separate jobs, for an event against the world: the build job writes the
 * artifacts into a folder, which the publish, release and deploy jobs read back, as `actions/upload-artifact` and
 * `actions/download-artifact` hand them over. The build and publish jobs, whose token reads only, see the platforms
 * through the case's `readOnly` replacements (as {@link draftBlind}). Its exit, interrupted where the world cut it off.
 */
export const jobsRunOn = (event: ReleaseEvent, readOnly: PortOverrides = {}) => {
  return Effect.fnUntraced(function* (world: FakeWorld, configFile: string, run: string) {
    const out = yield* temporaryDirectory({}).pipe(Effect.orDie);

    yield* startRun(world, run);

    const stageRun: StageRun = {
      configFlag: configFile,
      event,
    };

    const jobs = buildJob(stageRun, out).pipe(
      withWorldPlatforms(world, readOnly),
      Effect.andThen(
        laterJobs(world, stageRun, {
          out,
          readOnly,
        }),
      ),
    );

    return yield* jobs.pipe(inJob(world, run), runExit(world));
  });
};

/**
 * What a job whose token only reads (`contents: read`) sees of GitHub: every GitHub Release but the drafts, which
 * listing needs `contents: write` for.
 */
export const draftBlind = (world: FakeWorld): PortOverrides => {
  const { releases } = fakeGitHub(world);

  return {
    github: {
      releases: (tag) => {
        return Effect.map(releases(tag), Array.filter(Predicate.not(Struct.get('draft'))));
      },
    },
  };
};
