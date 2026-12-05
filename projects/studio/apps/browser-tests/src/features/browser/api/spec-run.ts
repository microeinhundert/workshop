import { Effect, FileSystem, Path, Schema } from 'effect';
import { ChildProcess } from 'effect/process';

import { synthesizedBrowsersPath } from '#src/features/browser/api/ffmpeg-build.ts';
import { PlaywrightReportSchema, reportedRun } from '#src/features/browser/model/playwright-report.ts';
import { BROWSERS_PATH_VARIABLE, REPORT_FILE, specEnvironment } from '#src/features/browser/model/spec-environment.ts';
import { specOutcome } from '#src/features/browser/model/spec-outcome.ts';
import { runTool, TOOL_SHUTDOWN_GRACE, type ToolRun } from '#src/shared/api/tool-run.ts';
import { packagePath } from '#src/shared/lib/package-paths.ts';
import { PLAYWRIGHT } from '#src/shared/model/playwright-command.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * Playwright's configuration, in this package.
 */
const PLAYWRIGHT_CONFIG = 'playwright.config.ts';

/**
 * What one spec run needs: the dev server it opens, the spec file by its path inside this package, the folder for its
 * report and artifacts, and any environment variables of its own and any extra arguments for `playwright test`.
 */
interface SpecRunOptions {
  readonly args?: readonly string[];
  readonly output: string;
  readonly siteOrigin: string;
  readonly spec: string;
  readonly variables?: {
    readonly [key: string]: string;
  };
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
 * Runs one spec in a recorded browser against the dev server and returns its outcome. It runs Playwright with the browsers folder `requireFfmpegBuild` synthesized. A failing spec is an outcome,
 * not a failure: Playwright's exit code is not read, only its report.
 */
export const runSpec = Effect.fn('runSpec')(function* ({ args = [], output, siteOrigin, spec, variables = {} }: SpecRunOptions) {
  const config = yield* packagePath(PLAYWRIGHT_CONFIG);
  const cwd = yield* packagePath('.');
  const browsers = yield* synthesizedBrowsersPath;

  const command = ChildProcess.make(PLAYWRIGHT, ['test', '--config', config, ...args, spec], {
    cwd,
    env: specEnvironment(siteOrigin, output, {
      ...variables,
      [BROWSERS_PATH_VARIABLE]: browsers,
    }),
    extendEnv: true,
    forceKillAfter: TOOL_SHUTDOWN_GRACE,
    stdin: 'ignore',
  });

  const run = yield* runTool(`Playwright (${spec})`, command);
  const report = yield* readReport(run, output);

  return specOutcome(reportedRun(report));
});
