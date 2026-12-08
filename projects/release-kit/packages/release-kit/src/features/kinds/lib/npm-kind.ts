import { Effect, Function, Option } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import type { PublishOutcome } from '#src/features/kinds/model/publish-outcome.ts';
import { rejectionRecorded } from '#src/features/observe/lib/observe-project.ts';
import type { PlannedRelease } from '#src/features/plan/model/release-plan.ts';
import type { Artifact } from '#src/features/steps/model/artifact.ts';
import { PublishMissing, VersionConflict } from '#src/features/steps/model/step-failures.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { Npm } from '#src/shared/api/npm.ts';
import { NpmCommandFailed } from '#src/shared/model/npm-failures.ts';
import type { RegistryVersion } from '#src/shared/model/npm-records.ts';

/**
 * The `Build` step of an npm target: packs the workspace in the given folder into the release's artifact, with the
 * README written for npm where the target names one (`readme`, relative to the folder). A build has no durable fact to
 * probe; the later stages use this artifact and never rebuild.
 */
export const buildNpm = Effect.fn('buildNpm')(function* (release: PlannedRelease, folder: string, readme: Option.Option<string>) {
  const npm = yield* Npm;
  const tarball = yield* npm.pack(folder, readme);

  const artifact: Artifact = {
    commit: release.commit,
    kind: 'npm',
    tarball,
    version: release.version,
    workspace: release.workspace,
  };

  return artifact;
});

/**
 * Whether the version the registry holds is this release's: it is when it was packed from the same commit, which a
 * rerun's rebuild of the commit keeps even where the tarball's digest differs. Another commit, or none recorded, is a
 * final failure naming both, since a version on npm is never replaced.
 */
const matchRegistry = (release: PlannedRelease, found: RegistryVersion) => {
  if (Option.contains(found.gitHead, release.commit)) {
    return Effect.succeed<PublishOutcome>(found.status);
  }

  const recorded = Option.match(found.gitHead, {
    onNone: Function.constant('no recorded commit'),
    onSome: (commit) => {
      return `commit ${commit}`;
    },
  });

  return Effect.fail(
    VersionConflict.make({
      fix: 'A version on the registry is never replaced: add a changeset that bumps the version, and release that one.',
      message: `${release.workspace}@${release.version} is ${found.status} on the registry from ${recorded}, but this run releases commit ${release.commit}.`,
    }),
  );
};

/**
 * The version on the registry once staging said it is there: read it again and compare.
 */
const reprobe = Effect.fn('npmKind.reprobe')(function* (release: PlannedRelease) {
  const npm = yield* Npm;
  const found = yield* npm.version(release.workspace, release.version);

  if (Option.isNone(found)) {
    return yield* NpmCommandFailed.make({
      fix: 'Rerun the job: the registry refused the version as present but does not list it yet.',
      message: `The registry refused to stage ${release.workspace}@${release.version} as already there, yet does not list it.`,
    });
  }

  return yield* matchRegistry(release, found.value);
});

/**
 * Whether a version the registry lacks was handled before: tagged, or with a rejection recorded. npm frees a rejected
 * version, so a handled version missing from the registry was rejected and is never staged again.
 */
const handled = Effect.fn('handled')(function* (config: ReleaseConfig, release: PlannedRelease) {
  const gitHub = yield* GitHub;
  const tag = yield* gitHub.tag(release.tag);

  if (Option.isSome(tag)) {
    return true;
  }

  return yield* rejectionRecorded(config, release.workspace, release.version);
});

/**
 * The `Publish` step of an npm target, staging only. Probe: the registry's version, done when it came from the
 * released commit. Where the registry lacks it, a tag on it or a recorded rejection means it was rejected and npm freed
 * it, so it is never staged again (`refused`). Action: `npm stage publish` under the lane's dist-tag; a version staged
 * by another run meanwhile is compared like the probe's.
 */
export const publishNpm = Effect.fn('publishNpm')(function* (config: ReleaseConfig, release: PlannedRelease, artifact: Artifact) {
  const npm = yield* Npm;
  const found = yield* npm.version(release.workspace, release.version);

  if (Option.isSome(found)) {
    return yield* matchRegistry(release, found.value);
  }

  if (yield* handled(config, release)) {
    const refused: PublishOutcome = 'refused';

    return refused;
  }

  return yield* npm.stagePublish(artifact.tarball, release.distTag).pipe(
    Effect.as<PublishOutcome>('staged'),
    Effect.catchTag('VersionAlreadyExists', () => {
      return reprobe(release);
    }),
  );
});

/**
 * The `Publish` step's probe alone, for the jobs after the publish job, which never stage: the registry's version,
 * done when it came from the released commit; `refused` for a version npm freed on a rejection. A version the
 * registry lacks that was never handled is a failure, since the publish job did not stage it.
 */
export const probeNpm = Effect.fn('probeNpm')(function* (config: ReleaseConfig, release: PlannedRelease) {
  const npm = yield* Npm;
  const found = yield* npm.version(release.workspace, release.version);

  if (Option.isSome(found)) {
    return yield* matchRegistry(release, found.value);
  }

  if (yield* handled(config, release)) {
    const refused: PublishOutcome = 'refused';

    return refused;
  }

  return yield* PublishMissing.make({
    fix: 'Rerun the whole workflow, so that its publish job stages the version before this job runs.',
    message: `${release.workspace}@${release.version} is not on the registry: the publish job has not staged it.`,
  });
});
