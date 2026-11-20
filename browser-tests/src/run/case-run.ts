import { Effect, FileSystem } from 'effect';

import { BflScript } from '#src/bfl/bfl-script.ts';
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
 * Starts the Site for one case from nothing: empties its local storage, starts it against the stand-in, seeds the
 * case's scenario, whose builders script the fake BFL as they need, then selects the BFL behaviour the case's spec
 * runs under.
 */
const seededSite = Effect.fnUntraced(function* (testCase: TestCase, port: number) {
  const script = yield* BflScript;
  const standIn = yield* standInOrigin;

  yield* emptySiteState;
  const site = yield* siteDevServer({ port, standInOrigin: standIn });
  yield* seedSite({ siteOrigin: site.origin, standInOrigin: standIn }, testCase.scenario);
  yield* script.select(testCase.bflBehaviour);

  return site;
});

/**
 * Runs one case: seeds a fresh Site, runs the case's spec in a recorded browser and saves the recording. The Site
 * stops when the case ends, so the next case starts empty again.
 */
export const runCase = Effect.fn('runCase')(function* (testCase: TestCase, { port, results }: RunOptions) {
  const fileSystem = yield* FileSystem.FileSystem;
  const site = yield* seededSite(testCase, port);
  const output = yield* fileSystem.makeTempDirectoryScoped({ prefix: 'browser-tests-' });
  const outcome = yield* runSpec({ output, siteOrigin: site.origin, spec: testCase.spec });
  const files = yield* saveCaseFiles({ caseId: testCase.id, folder: results }, outcome);

  return caseResult(testCase, outcome, files);
}, Effect.scoped);
