import { Effect, Path } from 'effect';

import type { SpecWorkspace } from '#src/features/authoring/api/spec-workspace.ts';
import type { CaseAuthor } from '#src/features/authoring/model/case-author.ts';
import type { BrowserTestsOptions } from '#src/features/config/model/browser-tests-options.ts';
import type { PlannedCase } from '#src/features/plan/model/plan.ts';
import { saveCaseFiles } from '#src/features/run/api/case-files.ts';
import { CaseSpecs } from '#src/features/run/api/spec-run.ts';
import { settleCase } from '#src/features/run/lib/case-settlement.ts';
import { caseResult } from '#src/features/run/model/case-result.ts';

/**
 * Where a run executes its cases: the options of its Playwright runs (the tested URL and its start command), the
 * results folder, and the workspace of its throwaway files.
 */
export interface RunOptions {
  readonly options: BrowserTestsOptions;
  readonly results: string;
  readonly workspace: SpecWorkspace;
}

/**
 * Runs one spec of a case in Playwright ({@link CaseSpecs}), with an output folder of its own in the workspace.
 */
const runInPlaywright = ({ options, workspace }: RunOptions) => {
  return Effect.fn('runInPlaywright')(function* (spec: string) {
    const path = yield* Path.Path;
    const caseSpecs = yield* CaseSpecs;

    return yield* caseSpecs.run({
      options,
      output: path.join(workspace.folder, 'output', path.basename(spec, '.spec.ts')),
      spec,
    });
  });
};

/**
 * Runs one case to its verdict and saves what the browser kept of the last run of its spec. The author provides the
 * spec and judges its failures (`settleCase`).
 */
export const runCase = Effect.fn('runCase')(function* (planned: PlannedCase, author: CaseAuthor, options: RunOptions) {
  const settlement = yield* settleCase(author, runInPlaywright(options));

  const files = yield* saveCaseFiles(
    {
      caseId: planned.id,
      folder: options.results,
    },
    settlement.outcome,
  );

  return caseResult(planned, settlement, files);
});
