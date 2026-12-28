import { Effect, Function, Option, Predicate } from 'effect';

import { laneReleaseOf } from '#src/features/approval/lib/approval-release.ts';
import { filesVersionOf } from '#src/features/approval/lib/files-rejection-input.ts';
import { ApprovalRefused } from '#src/features/approval/model/approval-failures.ts';
import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { rejectedReference, type ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { npmTargetOf } from '#src/features/plan/model/release-lanes.ts';
import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { type FilesVersion, recordFilesRejection } from '#src/features/steps/lib/files-rejection.ts';
import { recordRejection } from '#src/features/steps/lib/npm-approval-step.ts';
import { isInScope, type JobScope, type StageRun } from '#src/features/steps/model/job-scope.ts';
import type { RejectionReport } from '#src/features/steps/model/run-summary.ts';
import { Npm } from '#src/shared/api/npm.ts';

/**
 * A version a manual run rejects: one of an npm target, or one of a `files` target with its files.
 */
type RejectedVersion = FilesVersion | LaneRelease;

/**
 * Whether a rejected version is of a `files` target.
 */
const isFilesVersion = (release: RejectedVersion): release is FilesVersion => {
  return Predicate.hasProperty(release, 'files');
};

/**
 * A referenced version as it was made in its release lane: one of an npm target ({@link laneReleaseOf}), whose
 * rejection gives up the files released with it as well, else one of a `files` target ({@link filesVersionOf}). A
 * package the Project has neither target for is refused as one that names no npm target.
 */
const rejectedVersion = Effect.fn('rejectedVersion')(function* (config: ReleaseConfig, reference: VersionReference) {
  if (Option.isSome(npmTargetOf(config, reference.workspace))) {
    const staged: RejectedVersion = yield* laneReleaseOf(config, reference);

    return staged;
  }

  const files = yield* filesVersionOf(config, reference);

  if (Option.isSome(files)) {
    return files.value;
  }

  const release: RejectedVersion = yield* laneReleaseOf(config, reference);

  return release;
});

/**
 * The version a manual run's `reject` input names, as it was made in its release lane; none for a run without the
 * input. The plan job starts the deploy job of that target and lane with it, which records the rejection. A reference
 * to no version the Project stages or releases files of is refused.
 */
export const rejectedRelease = (config: ReleaseConfig, event: ReleaseEvent) => {
  return Option.match(rejectedReference(event), {
    onNone: Function.constant(Effect.succeedNone),
    onSome: (reference) => {
      return Effect.asSome(rejectedVersion(config, reference));
    },
  });
};

/**
 * Refuses to record the rejection of a version the registry still holds, staged or published.
 */
const refuseHeld = Effect.fn('refuseHeld')(function* (configFlag: string, release: LaneRelease) {
  const npm = yield* Npm;
  const held = yield* npm.version(release.workspace, release.version);

  if (Option.isSome(held)) {
    return yield* ApprovalRefused.make({
      fix: `The \`reject\` input records only a rejection made on npmjs.com. Reject a staged version with \`npx release-kit reject --config ${configFlag} ${release.workspace}@${release.version}\`; no rejection undoes a published one.`,
      message: `${release.workspace} ${release.version} is ${held.value.status} on npm, so the manual run cannot record it as rejected.`,
    });
  }
});

/**
 * Records the rejection of a named version, by the kind of its target.
 */
const recordNamed = Effect.fn('recordNamed')(function* (config: ReleaseConfig, configFlag: string, release: RejectedVersion) {
  if (isFilesVersion(release)) {
    return yield* recordFilesRejection(config, release);
  }

  yield* refuseHeld(configFlag, release);

  return yield* recordRejection(config, release);
});

/**
 * The version of files a job of its target leaves to the job of its lane. The plan job read the version's lane before
 * this job did, and a run in between may have made its Deployment in another, so that no job of that lane started: the
 * job says so, since a rejection nobody recorded would otherwise pass in silence.
 */
const leftToAnotherLane = (named: Option.Option<RejectedVersion>, { target }: JobScope): Option.Option<RejectionReport> => {
  const left = Option.filter(named, (release) => {
    return isFilesVersion(release) && Option.contains(target, release.workspace);
  });

  return Option.map(left, (release) => {
    return {
      ...release,
      isRecorded: false,
    };
  });
};

/**
 * Records the rejection a manual run's `reject` input names in the deploy job of the version's target and lane, before
 * that job plans: its plan then deletes the version's draft and never releases it again. On npm it was made on
 * npmjs.com, and a version the registry still holds (staged or published) is refused, since npm frees only a rejected
 * one; for a `files` target the input itself gives the version up ({@link recordFilesRejection}). Answers with the
 * version whose rejection it recorded, or with one it left to another lane's job ({@link leftToAnotherLane}); none for
 * a run without the input and for a job of another target, which records nothing.
 */
export const recordRejectionInput = Effect.fn('recordRejectionInput')(function* (config: ReleaseConfig, { configFlag, event }: StageRun, scope: JobScope) {
  const named = yield* rejectedRelease(config, event);
  const ours = Option.filter(named, isInScope(scope));

  if (Option.isNone(ours)) {
    return leftToAnotherLane(named, scope);
  }

  yield* recordNamed(config, configFlag, ours.value);

  return Option.some<RejectionReport>({
    ...ours.value,
    isRecorded: true,
  });
});
