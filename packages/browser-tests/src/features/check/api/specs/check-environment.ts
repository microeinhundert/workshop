import { Config, Effect } from 'effect';

import { CHECK_RUN_VARIABLE, decodeCheckRun } from '#src/features/check/model/check-run.ts';

/**
 * The run of `browser-tests check` that started Playwright, read once from {@link CHECK_RUN_VARIABLE} when Playwright
 * loads the configuration and again in each worker that loads the spec. Without it the configuration does not load:
 * `check` is the only way to run it.
 */
export const CHECK_RUN = Effect.gen(function* () {
  const json = yield* Config.String(CHECK_RUN_VARIABLE);

  return yield* decodeCheckRun(json);
}).pipe(Effect.runSync);
