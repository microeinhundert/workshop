import { Effect, Path } from 'effect';

import { readBaseline, writeBaseline } from '#src/features/baseline/api/baseline-file.ts';
import { baselineChange, rerecordedBaseline } from '#src/features/baseline/model/baseline.ts';
import { baselinePath, checkIds, differsFromSynced, type RunOptions, selectedChecks, syncedIds, violationsOf } from '#src/features/check/lib/check-run.ts';
import type { LoadedConfig } from '#src/features/config/lib/config-loading.ts';

/**
 * The baseline as it is and as a sync would write it: the configuration's Checks, or the ones the options name, run
 * over the repository at the root, their Violations recorded anew, every entry or only the named Checks' entries.
 */
const syncedFile = Effect.fnUntraced(function* (config: LoadedConfig, options: RunOptions) {
  const path = yield* Path.Path;
  const file = baselinePath(path, config, options.root);
  const checks = yield* selectedChecks(config, options);
  const violations = yield* violationsOf(config, options.root, checks);
  const old = yield* readBaseline(file);

  return {
    file,
    old,
    updated: rerecordedBaseline(old, syncedIds(old, options, checkIds(checks)), violations),
  };
});

/**
 * Runs the configuration's Checks, or the ones the options name, over the repository at the root and writes their
 * Violations to the baseline, sorted by entry id and subject so that the same Violations always write the same text:
 * every entry anew, or only the entries of the Checks the options name, the others kept. Returns the baseline's path
 * and how many entries it added and removed.
 */
export const syncBaseline = Effect.fn('syncBaseline')(function* (config: LoadedConfig, options: RunOptions) {
  const { file, old, updated } = yield* syncedFile(config, options);

  yield* writeBaseline(file, updated);

  return {
    ...baselineChange(old, updated),
    file,
  };
});

/**
 * Whether the baseline holds what {@link syncBaseline} would write with the same options, without writing it: the
 * baseline's path, how many entries a sync would add and remove, and whether it is stale, which an entry to add or
 * remove makes it, and so does an order other than the sorted one a sync writes. A missing baseline is stale only when
 * a sync would record a Violation.
 */
export const checkBaseline = Effect.fn('checkBaseline')(function* (config: LoadedConfig, options: RunOptions) {
  const { file, old, updated } = yield* syncedFile(config, options);
  const stale = yield* differsFromSynced(old, updated);

  return {
    ...baselineChange(old, updated),
    file,
    stale,
  };
});
