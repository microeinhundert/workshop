import { Array, Effect } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { settingsCheck } from '#src/features/settings/lib/settings-check.ts';
import { approvalLines } from '#src/features/settings/model/lane-approvals.ts';
import { Runner } from '#src/shared/api/runner.ts';

/**
 * The one notice of the settings the token could not read: the workflow token may not read every setting (it can never
 * list the secrets), so a refused read is no warning on every run.
 */
const unreadNotice = (unread: readonly [string, ...string[]]) => {
  const reads = Array.map(unread, (read) => {
    return `- ${read}`;
  });

  return Array.join(["release-kit left out of its settings check what this token may not read; `release-kit status` with a maintainer's token checks it:", ...reads], '\n');
};

/**
 * Checks the repository's settings for a plan: an `### Approval` section in the job summary, saying how each lane is
 * approved, a warning on the run for each setting that drifted from what `setup` makes, and one notice naming the
 * settings GitHub refused to show the token. A refused read never fails the plan; a read GitHub did not answer does.
 */
export const reportSettings = Effect.fn('reportSettings')(function* (config: ReleaseConfig) {
  const runner = yield* Runner;
  const check = yield* settingsCheck(config);

  yield* runner.summary(`\n### Approval\n\n${Array.join(approvalLines(check.approvals), '\n')}\n`);

  yield* Effect.forEach(
    check.drift,
    (warning) => {
      return runner.warning(warning);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  if (Array.isReadonlyArrayNonEmpty(check.unread)) {
    yield* runner.notice(unreadNotice(check.unread));
  }
});
