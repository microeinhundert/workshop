import { WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Context, Duration, Effect, FileSystem, Layer, Path, Schema, Struct, Tuple } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { BrowserTestsOptions } from '#src/features/config/model/browser-tests-options.ts';
import { PlaywrightReportSchema, reportedRun } from '#src/features/run/model/playwright-report.ts';
import { specOutcome } from '#src/features/run/model/spec-outcome.ts';
import { CASE_VIEWPORT, encodeCaseOptions, REPORT_FILE, specRunEnvironment } from '#src/features/run/model/spec-run-environment.ts';
import { packageRoot, playwrightCli } from '#src/shared/api/playwright-cli.ts';
import { runTool, type ToolRun } from '#src/shared/api/tool-run.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * The Playwright configuration a case's spec runs under, in this package's root: it reads the options from the
 * environment.
 */
const CASE_CONFIG = 'case.config.ts';

/**
 * What one spec run needs: the options of the run (the tested URL, its start command, headers and the like), the
 * spec's file, and the folder its report and what the browser kept go to. Both paths are absolute.
 */
export interface SpecRun {
  readonly options: BrowserTestsOptions;
  readonly output: string;
  readonly spec: string;
}

/**
 * Reads Playwright's report file.
 */
const decodeReport = Schema.decodeEffect(PlaywrightReportSchema);

/**
 * Reads the report Playwright wrote. A run that left no readable report did not get as far as running the spec, so
 * it fails with what Playwright printed.
 */
const readReport = Effect.fnUntraced(function* (run: ToolRun, output: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* Effect.flatMap(fileSystem.readFileString(path.join(output, REPORT_FILE)), decodeReport).pipe(
    Effect.mapError((cause) => {
      return ToolFailed.make({
        message: `${run.tool} left no report (exit code ${run.exitCode}): ${cause.message}`,
        output: run.output,
      });
    }),
  );
});

/**
 * The options of one spec run: the run's own, at the one case viewport, with the spec's folder as the folder of specs
 * and its output folder as Playwright's.
 */
const specRunOptions = ({ options, output }: SpecRun, folder: string): BrowserTestsOptions => {
  return Struct.assign(options, {
    output,
    specs: folder,
    viewports: Tuple.make(CASE_VIEWPORT),
  });
};

/**
 * Runs one spec of a case with Playwright's test runner and returns its outcome: why it failed, or none when it passed,
 * with its trace and the screenshot of a failure. A failing spec is an outcome, not a failure: Playwright's exit code
 * is not read, only its report. Every run starts the start command anew, so each spec, a repaired one included, starts
 * from the same server.
 */
export const runSpec = Effect.fn('runSpec')(function* (run: SpecRun) {
  const path = yield* Path.Path;
  const root = yield* packageRoot;
  const cli = yield* playwrightCli;
  const optionsJson = yield* encodeCaseOptions(specRunOptions(run, path.dirname(run.spec)));

  const command = ChildProcess.make('node', [cli, 'test', '--config', path.join(root, CASE_CONFIG), '--reporter', 'json', '--trace', 'on', run.spec], {
    cwd: root,
    env: specRunEnvironment(optionsJson, path.join(run.output, REPORT_FILE)),
    extendEnv: true,
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });

  // No deadline of its own: a spec's length is what the spec does, and `run` bounds the whole run with its
  // `--time-limit`.
  const ran = yield* runTool(`Playwright (${path.basename(run.spec)})`, command, Duration.infinity);
  const report = yield* readReport(ran, run.output);

  return specOutcome(reportedRun(report));
});

/**
 * The platform a spec run uses, which the layer is built with.
 */
type Platform = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path;

/**
 * Specs run with Playwright's test runner on the platform the layer is built with.
 */
const make = Effect.gen(function* () {
  const platform = yield* Effect.map(Effect.context<Platform>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, FileSystem.FileSystem, Path.Path));

  return {
    run: (run: SpecRun) => {
      return runSpec(run).pipe(
        Effect.catchTag(['BadArgument', 'IllegalArgumentError', 'SchemaError'], (cause) => {
          return Effect.fail(
            ToolFailed.make({
              message: `Could not run the spec ${run.spec}: ${cause.message}`,
              output: '',
            }),
          );
        }),
        Effect.provideContext(platform),
      );
    },
  };
});

/**
 * Where `run` executes the specs of its cases: Playwright's test runner, in this package's case configuration.
 */
export class CaseSpecs extends Context.Service<CaseSpecs>()('@microeinhundert/browser-tests/features/run/api/spec-run/CaseSpecs', {
  make,
}) {
  /**
   * Specs in Playwright, on the platform's processes and files.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
