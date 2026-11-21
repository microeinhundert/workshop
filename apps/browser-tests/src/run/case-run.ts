import { Effect, Path } from 'effect';

import type { CaseAuthor } from '#src/authoring/case-author.ts';
import type { SpecWorkspace } from '#src/authoring/spec-workspace.ts';
import { BflScript } from '#src/bfl/bfl-script.ts';
import { runSpec } from '#src/browser/spec-run.ts';
import type { PlannedCase } from '#src/plan/plan.ts';
import { saveCaseFiles } from '#src/run/case-files.ts';
import { caseResult } from '#src/run/case-result.ts';
import { settleCase } from '#src/run/case-settlement.ts';
import { seedSite } from '#src/seeding/seed-site.ts';
import { siteDevServer } from '#src/site/site-dev-server.ts';
import { emptySiteState } from '#src/site/site-state.ts';
import { standInOrigin } from '#src/site/stand-in-server.ts';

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
 * Runs one spec of a case on a Site of its own: empties the Site's local storage, starts it against the stand-in,
 * seeds the case's scenario, whose builders script the fake BFL as they need, selects the BFL behaviour the case
 * runs under, and runs the spec in a recorded browser. The Site stops when the run of the spec ends, so every spec,
 * a repaired one included, starts from the same state.
 */
const runOnFreshSite = (planned: PlannedCase, { port, workspace }: RunOptions) => {
  return Effect.fn('runOnFreshSite')(function* (spec: string) {
    const path = yield* Path.Path;
    const script = yield* BflScript;
    const standIn = yield* standInOrigin;

    yield* emptySiteState;

    const site = yield* siteDevServer({
      port,
      standInOrigin: standIn,
    });

    yield* seedSite(
      {
        siteOrigin: site.origin,
        standInOrigin: standIn,
      },
      planned.scenario,
    );
    yield* script.select(planned.bflBehaviour);

    return yield* runSpec({
      output: path.join(workspace.folder, 'output', path.basename(spec, '.spec.ts')),
      siteOrigin: site.origin,
      spec,
    });
  }, Effect.scoped);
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
