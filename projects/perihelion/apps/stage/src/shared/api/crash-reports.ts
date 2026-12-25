import { Array, Effect, FileSystem, Option, Order, Path, pipe, Schema, String } from 'effect';

import { lastWritten } from '#src/shared/api/file-times.ts';

/**
 * What a result file says of the engine's process: its id.
 */
const EngineProcess = Schema.fromJsonString(
  Schema.Struct({
    pid: Schema.Int,
  }),
);

/**
 * Decodes the text of a result file.
 */
const decodeProcess = Schema.decodeEffect(EngineProcess);

/**
 * How the name of the folder begins that the engine writes the report of a crash of one of its processes into
 * (`FMacCrashContext::GenerateCrashInfoAndLaunchReporter`): `CrashReport-UE-Perihelion-pid-40981-<id>`.
 */
const reportStart = (pid: number) => {
  return `CrashReport-UE-Perihelion-pid-${pid}-`;
};

/**
 * The folder of the report the engine wrote as a run crashed, among those of every crash of the host: the newest of the
 * process the run's result file names, since the system gives an id again. The run's log may name neither the crash nor
 * its report: the engine closes it before the last of its exit. None where there is no such report, or where the crash
 * left only the short result file that names no process, or none that can be read.
 */
export const crashReportOf = Effect.fn('crashReportOf')(
  function* (resultFile: string, folder: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const text = yield* fileSystem.readFileString(resultFile);
    const { pid } = yield* decodeProcess(text);
    const names = yield* fileSystem.readDirectory(folder);

    const reports = yield* Effect.forEach(
      Array.filter(names, String.startsWith(reportStart(pid))),
      Effect.fnUntraced(function* (name) {
        const report = path.join(folder, name);

        return {
          report,
          writtenAt: yield* lastWritten(report),
        };
      }),
      {
        concurrency: 'unbounded',
      },
    );

    return pipe(
      reports,
      Array.sortWith(({ writtenAt }) => {
        return writtenAt;
      }, Option.makeOrder(Order.Number)),
      Array.last,
      Option.map(({ report }) => {
        return report;
      }),
    );
  },
  Effect.orElseSucceed(Option.none<string>),
);
