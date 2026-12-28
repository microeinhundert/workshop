import { Array, Option, Predicate } from 'effect';

import type { LintOnStopOptions } from '#src/features/lint/model/lint-on-stop-options.ts';
import { LINTER_PRESETS } from '#src/features/lint/model/linter-presets.ts';
import type { Linter } from '#src/features/lint/model/linter.ts';
import { listOr, presetTool, writtenTool } from '#src/features/project-tool/model/configured-tool.ts';

/**
 * A linter entry as the options hold it: written out, or a preset.
 */
type LinterEntry = LintOnStopOptions['linters'][number];

/**
 * A linter entry as the Policy runs it: a preset with the entry's `glob` and `whenFile` in place of its own, or the
 * linter the entry writes out.
 */
export const linterOf = (entry: LinterEntry): Linter => {
  if (Predicate.hasProperty(entry, 'preset')) {
    return presetTool(LINTER_PRESETS.get(entry.preset), entry);
  }

  return {
    ...writtenTool(entry),
    findings: Option.fromUndefinedOr(entry.findings),
    findingsExitCodes: Option.map(Option.fromUndefinedOr(entry.findingsExitCode), Array.ensure<number>),
    rerunOn: listOr(entry.rerunOn, []),
  };
};
