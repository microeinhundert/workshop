import { Array, Effect, FileSystem, Path, Result, String } from 'effect';

import { describedTie, isLogOfRun, type RunTie } from '#src/shared/model/engine-log.ts';
import { EngineResultUnreadable } from '#src/shared/model/stage-failures.ts';

/**
 * A log of the project's runs: its file's name and its text.
 */
interface ProjectLog {
  readonly name: string;
  readonly text: string;
}

/**
 * Whether a file of a log folder is a log of the project's runs: `Perihelion.log` of the last run, `Perihelion_2.log`
 * of a second instance running beside it, `Perihelion-backup-<time>.log` of a run the engine rotated away.
 */
const isProjectLog = (file: string) => {
  return String.startsWith(file, 'Perihelion') && String.endsWith(file, '.log');
};

/**
 * The logs of the project's runs in a log folder, in the order of their names.
 */
const projectLogsIn = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = yield* fileSystem.readDirectory(folder);
  const names = Array.sort(Array.filter(files, isProjectLog), String.Order);

  return yield* Effect.forEach(
    names,
    (name) => {
      return Effect.map(fileSystem.readFileString(path.join(folder, name)), (text): ProjectLog => {
        return {
          name,
          text,
        };
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The names of logs, in words: listed, or that there was none.
 */
const namesOf = (logs: readonly ProjectLog[]) => {
  if (Array.isReadonlyArrayEmpty(logs)) {
    return 'no Perihelion*.log';
  }

  return Array.join(
    Array.map(logs, ({ name }) => {
      return name;
    }),
    ', ',
  );
};

/**
 * The text of the one log among the logs of a folder that the run tied to wrote. Fails with `EngineResultUnreadable`
 * where none is the run's, naming the logs looked at, and where more than one could be, naming them.
 */
const requireOneRunLog = (folder: string, tie: RunTie, logs: readonly ProjectLog[]): Result.Result<string, EngineResultUnreadable> => {
  const runLogs = Array.filter(logs, ({ text }) => {
    return isLogOfRun(tie)(text);
  });

  if (!Array.isReadonlyArrayNonEmpty(runLogs)) {
    return Result.fail(
      EngineResultUnreadable.make({
        message: `The engine left no log in ${folder} of the run that names ${describedTie(tie)}; it looked at ${namesOf(logs)}.`,
      }),
    );
  }

  if (runLogs.length > 1) {
    return Result.fail(
      EngineResultUnreadable.make({
        message: `The engine left ${runLogs.length} logs in ${folder} that each could be the run that names ${describedTie(tie)}, so none is read: ${namesOf(runLogs)}.`,
      }),
    );
  }

  return Result.succeed(Array.headNonEmpty(runLogs).text);
};

/**
 * The log the run tied to wrote into the log folder, found among every log of the project's runs there, since the
 * folder is shared by every checkout's runs and the engine rotates an earlier log to a backup as a run starts. Fails
 * with `EngineResultUnreadable` where no log there is the run's, naming the logs looked at, where more than one could
 * be, naming them, and where the folder or a log cannot be read.
 */
export const readRunLog = Effect.fn('readRunLog')(function* (folder: string, tie: RunTie) {
  const logs = yield* projectLogsIn(folder).pipe(
    Effect.mapError((cause) => {
      return EngineResultUnreadable.make({
        message: `The engine's logs in ${folder} could not be read: ${cause.message}`,
      });
    }),
  );

  return yield* Effect.fromResult(requireOneRunLog(folder, tie, logs));
});
