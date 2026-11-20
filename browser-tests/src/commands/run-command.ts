import { Array, Console, Effect, Path } from 'effect';
import { Command, Flag } from 'effect/cli';

import { FIXED_CASE } from '#src/cases/fixed-case.ts';
import { portFlag } from '#src/commands/port-flag.ts';
import type { CaseResult } from '#src/results/manifest.ts';
import { prepareResultsFolder, writeManifest } from '#src/results/results-folder.ts';
import { runCase, type RunOptions } from '#src/run/case-run.ts';
import { standInServerLayer } from '#src/site/stand-in-server.ts';

/**
 * Folder the results go to unless the caller picks another.
 */
const DEFAULT_RESULTS = 'results';

/**
 * The cases a run executes.
 */
const CASES = [FIXED_CASE];

/**
 * One line of the run's summary: the verdict of a case.
 */
const summaryLine = (result: CaseResult) => {
  return `${result.verdict}: ${result.id}`;
};

/**
 * Runs every case and writes the results folder: the manifest and one recording per case. A failed case is a result,
 * not an error; the command fails only when a case could not be run at all.
 */
const run = Effect.fn('run')(function* ({ port, results }: RunOptions) {
  const path = yield* Path.Path;
  const folder = path.resolve(results);

  yield* prepareResultsFolder(folder);

  const cases = yield* Effect.forEach(
    CASES,
    (testCase) => {
      return runCase(testCase, { port, results: folder });
    },
    { concurrency: 1 },
  );

  yield* writeManifest(folder, { cases });
  yield* Console.log(Array.join([...Array.map(cases, summaryLine), `Results written to ${folder}`], '\n'));
});

/**
 * `run`: executes the test cases against the Site with a fake BFL, each seeded and recorded, and writes the results
 * folder the `report` command reads.
 */
export const runCommand = Command.make(
  'run',
  {
    port: portFlag,
    results: Flag.String('results').pipe(Flag.withDescription('Folder the manifest and the recordings are written to'), Flag.withDefault(DEFAULT_RESULTS)),
  },
  run,
).pipe(Command.withDescription('Run the test cases in a recorded browser and write the results folder'), Command.provide(standInServerLayer));
