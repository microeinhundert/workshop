import { Array, Effect, Option, Path, Predicate } from 'effect';

import { readBaseline } from '#src/features/baseline/api/baseline-file.ts';
import { baselineOfIds, compareWithBaseline } from '#src/features/baseline/model/baseline.ts';
import { checkContext } from '#src/features/check/lib/check-context.ts';
import { ChecksUnknown } from '#src/features/check/model/check-failures.ts';
import type { CheckReport } from '#src/features/check/model/check-report.ts';
import type { Check, CheckContext, Violation } from '#src/features/check/model/check.ts';
import type { LoadedConfig } from '#src/features/config/lib/config-loading.ts';

/**
 * Where the baseline lives when no configuration file sets it: at the repository root.
 */
export const DEFAULT_BASELINE = 'workspace-checks.baseline.json';

/**
 * What a run checks: the repository root, and the ids of the Checks to run, every configured one when absent.
 */
export interface RunOptions {
  /**
   * The ids of the Checks to run, comparing only their part of the baseline; every configured Check when absent.
   */
  readonly checks?: readonly string[];
  /**
   * The repository root, absolute.
   */
  readonly root: string;
}

/**
 * The absolute path of a configuration's baseline in the repository at the root.
 */
export const baselinePath = (path: Path.Path, config: LoadedConfig, root: string) => {
  return Option.getOrElse(config.baseline, () => {
    return path.join(root, DEFAULT_BASELINE);
  });
};

/**
 * The ids of the Checks a run runs, which its comparison with the baseline is limited to when the options name some.
 */
export const checkIds = (checks: readonly Check[]) => {
  return Array.map(checks, (check) => {
    return check.id;
  });
};

/**
 * The fix of a run asked for Checks no entry has: the ids the configuration has, or that it has none.
 */
const configuredIdsFix = (checks: readonly Check[]) => {
  if (!Array.isReadonlyArrayNonEmpty(checks)) {
    return 'The configuration has no Checks: add an entry with that id to its `checks`, or run without `--check`.';
  }

  return `Name the Check by the id of its entry: ${Array.join(checkIds(checks), ', ')}.`;
};

/**
 * The configured Checks a run runs: those the options name, every one when they name none. Fails with `ChecksUnknown`
 * when the options name an id no entry has, so that a misspelt id never runs nothing and passes.
 */
export const selectedChecks = Effect.fn('selectedChecks')(function* (config: LoadedConfig, options: RunOptions) {
  const { checks } = options;

  if (Predicate.isUndefined(checks)) {
    return config.checks;
  }

  const unknown = Array.difference(Array.dedupe(checks), checkIds(config.checks));

  if (Array.isReadonlyArrayNonEmpty(unknown)) {
    return yield* ChecksUnknown.make({
      fix: configuredIdsFix(config.checks),
      ids: unknown,
      message: `No entry of the configuration has the ${unknown.length === 1 ? 'id' : 'ids'} ${Array.join(unknown, ', ')}.`,
    });
  }

  return Array.filter(config.checks, (check) => {
    return Array.contains(checks, check.id);
  });
});

/**
 * The Violations a Check finds in the context, each naming the Check's id as its entry.
 */
export const checkViolations = (context: CheckContext) => {
  return (check: Check) => {
    return Effect.map(check.run(context), (findings) => {
      return Array.map(findings, (finding): Violation => {
        return {
          ...finding,
          entry: check.id,
        };
      });
    });
  };
};

/**
 * The check context of a configuration's run over the repository at the root, read once for every Check it runs.
 */
export const runContext = Effect.fn('runContext')(function* (config: LoadedConfig, root: string) {
  const path = yield* Path.Path;

  return yield* checkContext(root, {
    baseline: baselinePath(path, config, root),
    description: config.description,
    files: config.files,
  });
});

/**
 * The Violations the given Checks find in the repository at the root, in the order of the Checks.
 */
export const violationsOf = Effect.fn('violationsOf')(function* (config: LoadedConfig, root: string, checks: readonly Check[]) {
  const context = yield* runContext(config, root);

  const found = yield* Effect.forEach(checks, checkViolations(context), {
    concurrency: 1,
  });

  return Array.flatten(found);
});

/**
 * Runs the configuration's Checks, or the ones the options name, over the repository at the root, and compares their
 * Violations with the baseline (a missing one is empty), limited to the ids that ran when the options name some: the
 * Violations it finds, those the baseline does not record and the recorded ones that no longer occur.
 */
export const runChecks = Effect.fn('runChecks')(function* (config: LoadedConfig, options: RunOptions) {
  const path = yield* Path.Path;
  const checks = yield* selectedChecks(config, options);
  const ran = checkIds(checks);
  const violations = yield* violationsOf(config, options.root, checks);
  const recorded = yield* readBaseline(baselinePath(path, config, options.root));
  const compared = Predicate.isUndefined(options.checks) ? recorded : baselineOfIds(recorded, ran);

  const report: CheckReport = {
    ...compareWithBaseline(violations, compared),
    ran,
    violations,
  };

  return report;
});
