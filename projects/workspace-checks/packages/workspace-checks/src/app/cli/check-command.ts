// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { answering } from '@microeinhundert/effect-kit';
import { Array, Console, Effect, Path, Schema } from 'effect';
import { Command } from 'effect/cli';

import { ChecksFailed } from '#src/app/cli/command-failures.ts';
import { ChecksFlag, JsonFlag, RootFlag, type RunFlags } from '#src/app/cli/command-flags.ts';
import { counted, violationText } from '#src/app/cli/command-output.ts';
import { commandFailure, configuredRun } from '#src/app/cli/configured-run.ts';
import type { BaselineEntry } from '#src/features/baseline/model/baseline.ts';
import { baselinePath, runChecks } from '#src/features/check/lib/check-run.ts';
import { type CheckReport, CheckReportSchema } from '#src/features/check/model/check-report.ts';

/**
 * A run's report as one JSON value.
 */
const encodeReport = Schema.encodeEffect(
  Schema.fromJsonString(CheckReportSchema, {
    space: 2,
  }),
);

/**
 * A stale baseline entry as `check` prints it: what the baseline records that no longer occurs, and its fix.
 */
const staleText = (file: string, stale: BaselineEntry) => {
  return `${stale.entry}: the baseline ${file} records ${stale.subject}, which the Check no longer finds.\nFix: Run \`workspace-checks baseline sync\` to drop it, and commit ${file}.`;
};

/**
 * The line that sums up a run that failed: how many new Violations and stale baseline entries it found.
 */
const failureSummary = (report: CheckReport) => {
  if (report.unsorted) {
    return 'workspace-checks check found the baseline in another order than `workspace-checks baseline sync` writes.';
  }

  return `workspace-checks check found ${counted(report.newViolations.length, 'new Violation')} and ${counted(report.staleEntries.length, 'stale baseline entry', 'stale baseline entries')}.`;
};

/**
 * The failure of a run whose baseline records exactly the Violations
 * found, but in another order than `baseline sync` writes.
 */
const unsortedText = (file: string) => {
  return `workspace-checks check found the baseline ${file} in another order than \`workspace-checks baseline sync\` writes.\nFix: Run \`workspace-checks baseline sync\` and commit ${file}.`;
};

/**
 * What `check` prints when it fails without `--json`: the summary, then every new
 * Violation and stale baseline entry with its fix, or what an unsorted baseline needs.
 */
const failureText = (file: string, report: CheckReport) => {
  if (report.unsorted) {
    return unsortedText(file);
  }

  const findings = [
    ...Array.map(report.newViolations, violationText),
    ...Array.map(report.staleEntries, (stale) => {
      return staleText(file, stale);
    }),
  ];

  return Array.join([failureSummary(report), ...findings], '\n\n');
};

/**
 * What `check` prints when it passes: how many Checks ran and how many Violations
 * they found, all recorded; nothing with `--json`, whose report says it.
 */
const passed = (report: CheckReport, json: boolean) => {
  if (json) {
    return Effect.void;
  }

  return Console.log(`workspace-checks check passed: ${counted(report.ran.length, 'Check')} ran, ${counted(report.violations.length, 'Violation')} found, every one in the baseline.`);
};

/**
 * The flags of `check`.
 */
type CheckFlags = RunFlags & {
  readonly json: boolean;
};

/**
 * Runs the configured Checks, or the ones `--check` names, and compares their Violations with the baseline: prints
 * what passed, or fails with `ChecksFailed`, naming every new Violation and stale entry with its fix, or a baseline in
 * another order than `baseline sync` writes; with `--json`, prints the report as one JSON value either way.
 */
const check = Effect.fn('check')(function* (flags: CheckFlags) {
  const path = yield* Path.Path;
  const { config, options } = yield* configuredRun(flags);
  const report = yield* runChecks(config, options).pipe(Effect.mapError(commandFailure));

  if (flags.json) {
    const json = yield* Effect.orDie(encodeReport(report));

    yield* Console.log(json);
  }

  if (!Array.isReadonlyArrayNonEmpty(report.newViolations) && !Array.isReadonlyArrayNonEmpty(report.staleEntries) && !report.unsorted) {
    return yield* passed(report, flags.json);
  }

  return yield* ChecksFailed.make({
    message: flags.json ? failureSummary(report) : failureText(baselinePath(path, config, options.root), report),
  });
}, answering);

/**
 * `check`: whether the repository matches its baseline.
 */
export const checkCommand = Command.make(
  'check',
  {
    checks: ChecksFlag,
    json: JsonFlag,
    root: RootFlag,
  },
  check,
).pipe(Command.withDescription('Run the configured Checks and fail on a Violation the baseline does not record, a recorded one that no longer occurs or a baseline in another order than `baseline sync` writes, naming each with its fix'));
