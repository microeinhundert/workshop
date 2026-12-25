import { unindent } from '@microeinhundert/effect-kit';
import type { ProcessAnswer } from '@microeinhundert/test-kit';
import { Array, Clock, Duration, Effect, FileSystem, flow, Option, Path, String, Tuple } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { StageProject } from '#src/shared/api/stage-project.ts';
import { withEngineResult } from '#tests/helpers/agent-runs.ts';
import { argumentsOf, withWrittenFiles } from '#tests/helpers/stage-fixtures.ts';

/**
 * How the engine ends as it crashes in agent mode.
 */
export const CRASHED: ProcessAnswer = {
  exitCode: 3,
  stderr: '',
  stdout: '',
};

/**
 * The folder the engine writes the report of a crash of its process 40981 into, among those of other crashes.
 */
export const CRASH_REPORT = 'CrashReport-UE-Perihelion-pid-40981-D59DCC6C7A4E589A0A63838E494568C0';

/**
 * The result file of a run that crashed as it exited, as the engine writes it over the one of its clean end, beside the
 * fields the command does not read.
 */
export const CRASHED_RESULT_TEXT = unindent`
  {
   "schema": 1,
   "kind": "ue_process_result",
   "exit_code": 3,
   "reason": "fatal_or_crash",
   "agent_mode": true,
   "exe": "UnrealEditor-Cmd",
   "pid": 40981,
   "exit_request": null,
   "fatal_message": null
  }
`;

/**
 * The folder the report of a crash is written into, among the crash reports of the stand-in project an engine program
 * is started on; none for another program.
 */
const crashReportOfRun = flow(argumentsOf, Array.head, Option.filter(String.endsWith('Perihelion.uproject')), Option.map(String.replace(/[^/]+$/u, `Saved/Crashes/${CRASH_REPORT}`)));

/**
 * Runs an effect whose engine writes the report of its crash among the crash reports of the stand-in project, and the
 * result file of a crash where its command line names it; for an effect run under `withScriptedProcesses`.
 */
export const withCrashReport = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
  return withWrittenFiles(withEngineResult(CRASHED_RESULT_TEXT)(effect), {
    filesOf: flow(
      crashReportOfRun,
      Option.map((report) => {
        return Tuple.make(report, 'CrashContext.runtime-xml');
      }),
      Option.toArray,
    ),
    text: '<FGenericCrashContext/>',
  });
};

/**
 * Runs an effect whose engine crashes as under {@link withCrashReport}, a minute into its run and a minute before its
 * end by the test's clock, which dates the report.
 */
export const withCrashReportMidRun = Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) {
  const fileSystem = yield* FileSystem.FileSystem;

  /**
   * Lets the run's two minutes pass and dates its crash report to the moment between them.
   */
  const crash = Effect.fnUntraced(function* (report: string) {
    yield* TestClock.adjust(Duration.minutes(1));

    const crashedAt = (yield* Clock.currentTimeMillis) / 1000;

    yield* fileSystem.utimes(report, crashedAt, crashedAt);
    yield* TestClock.adjust(Duration.minutes(1));
  });

  const run = Effect.updateService(effect, ChildProcessSpawner.ChildProcessSpawner, (spawner) => {
    return ChildProcessSpawner.make(
      Effect.fnUntraced(function* (command) {
        const handle = yield* spawner.spawn(command);

        yield* Effect.forEach(Option.toArray(crashReportOfRun(command)), crash, {
          concurrency: 1,
          discard: true,
        });

        return handle;
      }),
    );
  });

  return yield* withCrashReport(run);
});

/**
 * Runs an effect whose engine crashes and leaves no crash report, where an earlier process of the same id left one
 * before the effect began.
 */
export const withEarlierCrashReport = Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { crashReports } = yield* StageProject;

  yield* fileSystem.makeDirectory(path.join(crashReports, CRASH_REPORT), {
    recursive: true,
  });

  return yield* withEngineResult(CRASHED_RESULT_TEXT)(effect);
});
