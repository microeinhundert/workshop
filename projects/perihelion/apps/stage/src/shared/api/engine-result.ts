import { ownProcessId } from '@microeinhundert/effect-kit';
import { DateTime, Effect, FileSystem, Path, pipe, Schema, String } from 'effect';

import { runEngineInTurn } from '#src/shared/api/engine-line.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { EngineResult, requireCleanRun } from '#src/shared/model/engine-result.ts';
import type { EngineRun } from '#src/shared/model/engine-run.ts';
import { EngineResultUnreadable, RunFilesUnwritable } from '#src/shared/model/stage-failures.ts';

/**
 * Decodes the text of a result file.
 */
const decodeResult = Schema.decodeEffect(Schema.fromJsonString(EngineResult));

/**
 * The files an agent-mode run of the engine writes where only it writes: its log and its result file.
 */
interface RunFiles {
  readonly log: string;
  readonly result: string;
}

/**
 * The kind of a run as the names of its files begin: its title without its article, in lower-case words joined by
 * dashes (`capture`, `generator`).
 */
const kindOf = (title: string) => {
  return pipe(title, String.toLowerCase, String.replace(/^the /u, ''), String.replaceAll(/[^a-z0-9]+/gu, '-'));
};

/**
 * A moment as the names of a run's files hold it, in UTC to the second, as the engine names the backups of its logs:
 * `2026.12.22-00.36.12`.
 */
const stampOf = (moment: DateTime.Utc) => {
  return pipe(DateTime.formatIso(moment), String.slice(0, 19), String.replaceAll('-', '.'), String.replace('T', '-'), String.replaceAll(':', '.'));
};

/**
 * The log and the result file a run gives itself in the checkout's `Saved/Logs/Runs`, named after its kind, the moment
 * it asks for its turn and the process of the command line that starts it (`capture-2026.12.22-00.36.12-4711.log`,
 * with `.result.json` beside it), so that no other run writes them, whichever checkout started it, and the commands
 * read the run's own rather than the last one in the engine's shared log folders, which every checkout's runs write to
 * and which the engine rotates as a run starts. Makes the folder first, since the engine writes a crash's result file
 * without making one. Fails with `RunFilesUnwritable`, naming the folder, where it cannot be made.
 */
const runFilesOf = Effect.fnUntraced(function* (run: EngineRun) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { runFiles } = yield* StageProject;
  const moment = yield* DateTime.now;
  const process = yield* ownProcessId;
  const stem = path.join(runFiles, `${kindOf(run.title)}-${stampOf(moment)}-${process}`);

  yield* fileSystem
    .makeDirectory(runFiles, {
      recursive: true,
    })
    .pipe(
      Effect.mapError((cause) => {
        return RunFilesUnwritable.make({
          message: `The folder ${runFiles} for ${String.uncapitalize(run.title)}'s own log and result file could not be made: ${cause.message}`,
        });
      }),
    );

  const files: RunFiles = {
    log: `${stem}.log`,
    result: `${stem}.result.json`,
  };

  return files;
});

/**
 * The run, writing its log and its result file where the given files are (`-ABSLOG=`, `-ResultFile=`).
 */
const writingInto = (run: EngineRun, files: RunFiles): EngineRun => {
  return {
    ...run,
    args: [...run.args, `-ABSLOG=${files.log}`, `-ResultFile=${files.result}`],
  };
};

/**
 * The result file an agent-mode run of the engine wrote where it was asked to. Fails with `EngineResultUnreadable`,
 * naming the file and the cause, where there is none or it is not a result.
 */
const readEngineResult = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  /**
   * The failure that names the file and why it is no result.
   */
  const unreadable = (cause: { readonly message: string }) => {
    return EngineResultUnreadable.make({
      message: `The engine left no readable result file ${file}: ${cause.message}`,
    });
  };

  const text = yield* fileSystem.readFileString(file).pipe(Effect.mapError(unreadable));

  return yield* decodeResult(text).pipe(Effect.mapError(unreadable));
});

/**
 * Runs an agent-mode run of the engine once it is its turn, with a log and a result file of its own, and passes on the
 * result and where its log is, since a run that exits with 0 may still have failed: succeeds with them, and fails with
 * `EngineRunUnclean` where the engine does not call the run ok, naming the reason, or it logged an error, naming the
 * count of each category and the first errors.
 */
export const runEngineCleanly = Effect.fn('runEngineCleanly')(function* (run: EngineRun) {
  const files = yield* runFilesOf(run);

  yield* runEngineInTurn(writingInto(run, files));
  const result = yield* readEngineResult(files.result);

  yield* Effect.fromResult(requireCleanRun(run.title, result));

  return {
    log: files.log,
    result,
  };
});
