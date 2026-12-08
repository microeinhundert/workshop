import { Array, Effect } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { settingsCheck } from '#src/features/settings/lib/settings-check.ts';
import { approvalLines } from '#src/features/settings/model/lane-approvals.ts';
import { Runner } from '#src/shared/api/runner.ts';

/**
 * Checks the repository's settings for a plan: an `### Approval` section in the job summary, saying how each lane is
 * approved, and a warning on the run for each setting that drifted from what `setup` makes or that the token could not
 * read. Never fails the plan.
 */
export const reportSettings = Effect.fn('reportSettings')(function* (config: ReleaseConfig) {
  const runner = yield* Runner;
  const check = yield* settingsCheck(config);

  yield* runner.summary(`\n### Approval\n\n${Array.join(approvalLines(check.approvals), '\n')}\n`);

  yield* Effect.forEach(
    check.warnings,
    (warning) => {
      return runner.warning(warning);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
