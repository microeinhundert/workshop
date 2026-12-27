import { Effect } from 'effect';

import { loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import { runEvent } from '#src/features/plan/lib/run-event.ts';
import type { StageRun } from '#src/features/steps/model/job-scope.ts';

/**
 * What a job of the reusable workflow starts from: the configuration file `--config` names and the event that started
 * the run, read from the job's environment ({@link runEvent}), which refuses a manual run's inputs that do not fit
 * before anything acts.
 */
export const jobRun = Effect.fn('jobRun')(function* (configFlag: string) {
  const { config } = yield* loadReleaseConfig(configFlag);
  const event = yield* runEvent(config);

  const run: StageRun = {
    configFlag,
    event,
  };

  return run;
});
