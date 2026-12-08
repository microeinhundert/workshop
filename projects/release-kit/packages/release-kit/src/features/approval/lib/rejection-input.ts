import { Effect, Option } from 'effect';

import { approvalRelease } from '#src/features/approval/lib/approval-release.ts';
import { ApprovalRefused } from '#src/features/approval/model/approval-failures.ts';
import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { recordRejection } from '#src/features/steps/lib/deploy-step.ts';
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
 * Records the rejection a manual run's `reject` input names, made on npmjs.com, before the run plans: the plan then
 * deletes the version's draft and never stages it again. A version the registry still holds (staged or published) is
 * refused, since npm frees only a rejected one.
 */
export const recordRejectionInput = Effect.fn('recordRejectionInput')(function* (configFlag: string, event: ReleaseEvent) {
  const input = rejectionInput(event);

  if (Option.isNone(input)) {
    return;
  }

  const npm = yield* Npm;
  const { config, release } = yield* approvalRelease(configFlag, input.value);
  const held = yield* npm.version(release.workspace, release.version);

  if (Option.isSome(held)) {
    return yield* ApprovalRefused.make({
      fix: `The \`reject\` input records only a rejection made on npmjs.com. Reject a staged version with \`npx release-kit reject --config ${configFlag} ${release.workspace}@${release.version}\`; no rejection undoes a published one.`,
      message: `${release.workspace} ${release.version} is ${held.value.status} on npm, so the manual run cannot record it as rejected.`,
    });
  }

  yield* recordRejection(config, release);
});
