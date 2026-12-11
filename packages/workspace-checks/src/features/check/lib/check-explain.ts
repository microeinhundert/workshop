import { Array, Duration, Effect, Option } from 'effect';

import { checkIds, checkViolations, runContext, type RunOptions, selectedChecks } from '#src/features/check/lib/check-run.ts';
import type { ChecksExplanation, ExplainedCheck } from '#src/features/check/model/check-explanation.ts';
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
 * The ids of the configuration's Checks that are not among the ones that run, in the order of the entries.
 */
const notRunIds = (config: LoadedConfig, ran: readonly Check[]) => {
  return Array.difference(checkIds(config.checks), checkIds(ran));
};

/**
 * Runs the configuration's Checks, or the ones the options name, over the repository at the root, one after another
 * on one reading of it, and gives each with its entry, the Violations it found and how long it took, in the order of
 * the entries, with the ids of the configured entries the options left out. It compares nothing with the baseline.
 */
export const explainChecks = Effect.fn('explainChecks')(function* (config: LoadedConfig, options: RunOptions) {
  const checks = yield* selectedChecks(config, options);
  const context = yield* runContext(config, options.root);
  const violationsIn = checkViolations(context);

  const explained = yield* Effect.forEach(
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

  const explanation: ChecksExplanation = {
    checks: explained,
    notRun: notRunIds(config, checks),
  };

  return explanation;
});
