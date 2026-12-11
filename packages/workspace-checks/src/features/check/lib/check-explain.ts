import { Array, Duration, Effect, Option } from 'effect';

import { checkViolations, runContext, type RunOptions, selectedChecks } from '#src/features/check/lib/check-run.ts';
import type { ExplainedCheck } from '#src/features/check/model/check-explanation.ts';
import type { Check } from '#src/features/check/model/check.ts';
import type { LoadedConfig } from '#src/features/config/lib/config-loading.ts';
import type { ConfiguredEntry } from '#src/features/config/model/configured-entry.ts';

/**
 * The entry of a configuration's Check, as the configuration runs it.
 */
const entryOf = (config: LoadedConfig, check: Check) => {
  return Option.getOrElse(
    Array.findFirst(config.entries, (entry) => {
      return entry.id === check.id;
    }),
    (): ConfiguredEntry => {
      return {
        id: check.id,
      };
    },
  );
};

/**
 * Runs the configuration's Checks, or the ones the options name, over the repository at the root, one after another
 * on one reading of it, and gives each with its entry, the Violations it found and how long it took, in the order of
 * the entries. It compares nothing with the baseline.
 */
export const explainChecks = Effect.fn('explainChecks')(function* (config: LoadedConfig, options: RunOptions) {
  const checks = yield* selectedChecks(config, options);
  const context = yield* runContext(config, options.root);
  const violationsIn = checkViolations(context);

  return yield* Effect.forEach(
    checks,
    (check) => {
      return Effect.map(Effect.timed(violationsIn(check)), ([duration, violations]): ExplainedCheck => {
        return {
          ...entryOf(config, check),
          millis: Duration.toMillis(duration),
          violations,
        };
      });
    },
    {
      concurrency: 1,
    },
  );
});
