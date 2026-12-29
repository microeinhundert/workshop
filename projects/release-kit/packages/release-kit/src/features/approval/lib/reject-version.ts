import { Effect, Option } from 'effect';

import { approvalRelease, publishedOnNpm } from '#src/features/approval/lib/approval-release.ts';
import { ApprovalRefused } from '#src/features/approval/model/approval-failures.ts';
import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { recordRejection } from '#src/features/steps/lib/npm-approval-step.ts';
import { stagingOf } from '#src/features/steps/lib/npm-rejection-sweep.ts';
import { deleteDrafts } from '#src/features/steps/lib/release-drafts.ts';
import { Npm } from '#src/shared/api/npm.ts';

/**
 * Rejects a release's staged publish on npm, which frees the version. Probe: npm holds no staging of it (rejected on
 * npmjs.com or by an earlier `reject`); a version npm has published is refused, since no rejection undoes it.
 */
const rejectStaging = Effect.fn('rejectStaging')(function* (release: LaneRelease) {
  const npm = yield* Npm;
  const staging = yield* stagingOf(release);

  if (Option.isSome(staging)) {
    return yield* npm.rejectStage(staging.value.stageId);
  }

  if (yield* publishedOnNpm(release)) {
    return yield* ApprovalRefused.make({
      fix: `Release a newer version of ${release.workspace} instead, or deprecate this one with \`npm deprecate\`.`,
      message: `${release.workspace} ${release.version} is already published on npm, which no rejection undoes.`,
    });
  }
});

/**
 * `reject`: rejects the staged publish of the version a `<package>@<version>` reference
 * names on npm ({@link rejectStaging}), records the rejection on its Deployment and
 * deletes its draft GitHub Release. The tag stays, and the version is never staged again.
 */
export const rejectVersion = Effect.fn('rejectVersion')(function* (configFlag: string, reference: VersionReference) {
  const { config, release } = yield* approvalRelease(configFlag, reference);

  yield* rejectStaging(release);
  yield* recordRejection(config, release);
  yield* deleteDrafts(release);
});
