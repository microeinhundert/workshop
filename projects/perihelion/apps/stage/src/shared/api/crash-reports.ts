import { Array, Effect, FileSystem, Option, Path, Schema, String } from 'effect';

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
 * The folder of the report the engine wrote as a run crashed, among those of every crash of the host: the one of the
 * process the run's result file names that was written since the run started, in milliseconds, since the system gives
 * an id again. The run's log may name neither the crash nor its report: the engine closes it before the last of its
 * exit. None where there is no such report, or where the crash left only the short result file that names no process,
 * or none that can be read.
 */
export const crashReportOf = Effect.fn('crashReportOf')(
  function* (resultFile: string, folder: string, startedAt: number) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const text = yield* fileSystem.readFileString(resultFile);
    const { pid } = yield* decodeProcess(text);
    const names = yield* fileSystem.readDirectory(folder);

    const written = yield* Effect.findFirst(Array.filter(names, String.startsWith(reportStart(pid))), (name) => {
      return Effect.map(
        lastWritten(path.join(folder, name)),
        Option.exists((writtenAt) => {
          return writtenAt >= startedAt;
        }),
      );
    });

    return Option.map(written, (name) => {
      return path.join(folder, name);
    });
  },
  Effect.orElseSucceed(Option.none<string>),
);
