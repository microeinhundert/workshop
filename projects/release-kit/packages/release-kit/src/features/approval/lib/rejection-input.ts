import { Effect, Function, Option } from 'effect';

import { approvalRelease, laneReleaseOf } from '#src/features/approval/lib/approval-release.ts';
import { ApprovalRefused } from '#src/features/approval/model/approval-failures.ts';
import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { recordRejection } from '#src/features/steps/lib/deploy-step.ts';
import { inScope, type JobScope } from '#src/features/steps/model/job-scope.ts';
import { Npm } from '#src/shared/api/npm.ts';

/**
 * The reference a manual run's `reject` input names, none for a push, a pull request or a manual run without it.
 */
const rejectionInput = (event: ReleaseEvent) => {
  return ReleaseEventSchema.match(event, {
    dispatch: ({ reject }) => {
      return Option.fromUndefinedOr(reject);
    },
    pull_request: () => {
      return Option.none<VersionReference>();
    },
    push: () => {
      return Option.none<VersionReference>();
    },
  });
};

/**
 * The version a manual run's `reject` input names, as it was made in its release lane; none for a run without the
 * input. The plan job starts the deploy job of that target and lane with it, which records the rejection. A reference
 * to no version the Project stages is refused.
 */
export const rejectedRelease = (config: ReleaseConfig, event: ReleaseEvent) => {
  return Option.match(rejectionInput(event), {
    onNone: Function.constant(Effect.succeedNone),
    onSome: (reference) => {
      return Effect.asSome(laneReleaseOf(config, reference));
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
 * Records the rejection a manual run's `reject` input names, made on npmjs.com, in the deploy job of the version's
 * target and lane, before that job plans: its plan then deletes the version's draft and never stages it again. A job of
 * another scope records nothing. A version the registry still holds (staged or published) is refused, since npm frees
 * only a rejected one.
 */
export const recordRejectionInput = Effect.fn('recordRejectionInput')(function* (configFlag: string, event: ReleaseEvent, scope: JobScope) {
  const input = rejectionInput(event);

  if (Option.isNone(input)) {
    return;
  }

  const { config, release } = yield* approvalRelease(configFlag, input.value);

  if (!inScope(scope)(release)) {
    return;
  }

  yield* refuseHeld(configFlag, release);
  yield* recordRejection(config, release);
});
