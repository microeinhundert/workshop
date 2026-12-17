import { Config, Effect } from 'effect';

import { CASE_RUN_VARIABLE, decodeCaseOptions } from '#src/features/run/model/spec-run-environment.ts';

/**
 * The options of the case's spec run that started Playwright, read once from {@link CASE_RUN_VARIABLE} when Playwright
 * loads the configuration. Without it the configuration does not load: `browser-tests run` is the only way to run it.
 */
export const CASE_OPTIONS = Effect.gen(function* () {
  const json = yield* Config.String(CASE_RUN_VARIABLE);

  return yield* decodeCaseOptions(json);
}).pipe(Effect.runSync);
