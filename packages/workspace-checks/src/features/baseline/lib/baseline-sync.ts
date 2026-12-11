import { Effect, Path, Predicate, Record } from 'effect';

import { readBaseline, writeBaseline } from '#src/features/baseline/api/baseline-file.ts';
import { baselineChange, rerecordedBaseline } from '#src/features/baseline/model/baseline.ts';
import { baselinePath, checkIds, type RunOptions, selectedChecks, violationsOf } from '#src/features/check/lib/check-run.ts';
import type { LoadedConfig } from '#src/features/config/lib/config-loading.ts';

/**
 * Runs the configuration's Checks, or the ones the options name, over the repository at the root and writes their
 * Violations to the baseline, sorted by entry id and subject so that the same Violations always write the same text:
 * every entry anew, or only the entries of the Checks the options name, the others kept. Returns the baseline's path
 * and how many entries it added and removed.
 */
export const syncBaseline = Effect.fn('syncBaseline')(function* (config: LoadedConfig, options: RunOptions) {
  const path = yield* Path.Path;
  const file = baselinePath(path, config, options.root);
  const checks = yield* selectedChecks(config, options);
  const violations = yield* violationsOf(config, options.root, checks);
  const old = yield* readBaseline(file);
  const ids = Predicate.isUndefined(options.checks) ? Record.keys(old) : checkIds(checks);
  const updated = rerecordedBaseline(old, ids, violations);

  yield* writeBaseline(file, updated);

  return {
    ...baselineChange(old, updated),
    file,
  };
});
