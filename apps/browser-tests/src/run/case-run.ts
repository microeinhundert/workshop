import { Effect, Path } from 'effect';

import type { CaseAuthor } from '#src/authoring/case-author.ts';
import type { SpecWorkspace } from '#src/authoring/spec-workspace.ts';
import type { PlannedCase } from '#src/plan/plan.ts';
import { saveCaseFiles } from '#src/run/case-files.ts';
import { caseResult } from '#src/run/case-result.ts';
import { settleCase } from '#src/run/case-settlement.ts';
import { SiteSpecs } from '#src/run/site-specs.ts';

/**
 * Where a run executes its cases: the port of the dev server, the results folder and the workspace of its throwaway
 * files.
 */
export interface RunOptions {
  readonly port: number;
  readonly results: string;
  readonly workspace: SpecWorkspace;
}

/**
 * Runs one spec of a case on a Site of its own ({@link SiteSpecs}) in a recorded browser, so every spec, a repaired one
 * included, starts from the same state.
 */
const runOnFreshSite = (planned: PlannedCase, { port, workspace }: RunOptions) => {
  return Effect.fn('runOnFreshSite')(function* (spec: string) {
    const path = yield* Path.Path;
    const siteSpecs = yield* SiteSpecs;

    return yield* siteSpecs.run(planned, port, {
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
  const settlement = yield* settleCase(author, runOnFreshSite(planned, options));

  const files = yield* saveCaseFiles(
    {
      caseId: planned.id,
      folder: options.results,
    },
    settlement.outcome,
  );

  return caseResult(planned, settlement, files);
});
