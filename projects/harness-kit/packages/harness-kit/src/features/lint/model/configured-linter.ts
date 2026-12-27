import { Option } from 'effect';

import type { LintOnStopOptions } from '#src/features/lint/model/lint-on-stop-options.ts';
import type { Linter } from '#src/features/lint/model/linter.ts';
import { writtenTool } from '#src/features/project-tool/model/configured-tool.ts';

/**
 * A linter entry as the options hold it.
 */
type LinterEntry = LintOnStopOptions['linters'][number];

/**
 * A linter entry as the Policy runs it.
 */
export const linterOf = (entry: LinterEntry): Linter => {
  return {
    ...writtenTool(entry),
    findings: Option.fromUndefinedOr(entry.findings),
  };
};
