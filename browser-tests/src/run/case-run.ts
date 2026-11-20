import { Effect, FileSystem } from 'effect';

import { runSpec } from '#src/browser/spec-run.ts';
import type { TestCase } from '#src/cases/test-case.ts';
import { caseResult } from '#src/results/case-result.ts';
import { saveCaseFiles } from '#src/run/case-files.ts';
import { seedSite } from '#src/seeding/seed-site.ts';
import { siteDevServer } from '#src/site/site-dev-server.ts';
import { emptySiteState } from '#src/site/site-state.ts';
import { standInOrigin } from '#src/site/stand-in-server.ts';

/**
 * Where a run executes its cases: the port of the dev server and the results folder.
 */
export interface RunOptions {
  readonly port: number;
  readonly results: string;
}

/**
 * Runs one case from nothing: empties the Site's local storage, starts the Site against the stand-in, seeds the
 * case's scenario, runs its spec in a recorded browser and saves the recording. The Site stops when the case ends,
 * so the next case starts empty again.
 */
export const runCase = Effect.fn('runCase')(function* (testCase: TestCase, { port, results }: RunOptions) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* emptySiteState;
  const standIn = yield* standInOrigin;
  const site = yield* siteDevServer({ port, standInOrigin: standIn });
  yield* seedSite(site.origin, testCase.scenario);

  const output = yield* fileSystem.makeTempDirectoryScoped({ prefix: 'browser-tests-' });
  const outcome = yield* runSpec({ output, siteOrigin: site.origin, spec: testCase.spec });
  const files = yield* saveCaseFiles({ caseId: testCase.id, folder: results }, outcome);

  return caseResult(testCase, outcome, files);
}, Effect.scoped);
