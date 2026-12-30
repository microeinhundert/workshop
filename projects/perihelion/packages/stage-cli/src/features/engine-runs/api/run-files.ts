import { ownProcessId } from '@microeinhundert/effect-kit';
import { Array, DateTime, Effect, FileSystem, Option, Order, Path, pipe, Record, Schema, String } from 'effect';

import { decodeEngineResult } from '#src/features/engine-runs/model/engine-result.ts';
import { RunFilesUnwritable } from '#src/features/engine-runs/model/engine-run-failures.ts';
import type { UnattendedRun } from '#src/features/engine-runs/model/engine-run.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * How many runs keep their files, about 300 KB each and up to 2.5 MB for
 * all the Automation tests: enough to look back over a day's sitting.
 */
const RUNS_KEPT = 50;

/**
 * The files an agent-mode run of the engine writes where only it writes: its log and its result file.
 */
export interface RunFiles {
  readonly log: string;
  readonly result: string;
}

/**
 * The name of a run's file: the run's own part, which holds the
 * moment it started, and the ending of its log or its result file.
 */
const RUN_FILE = /^([a-z0-9-]+-(\d{4}\.\d{2}\.\d{2}-\d{2}\.\d{2}\.\d{2})-\d+)\.(?:log|result\.json)$/u;

/**
 * A file of an earlier run: its name, the run's own part of it and the moment the run started, as the name holds them.
 */
interface EarlierFile {
  readonly file: string;
  readonly moment: string;
  readonly run: string;
}

/**
 * The key of a result file that holds the markers of the run (`UE_RUN …`), which its log holds as well.
 */
const MARKERS = 'markers';

/**
 * A result file as the JSON object it is, written with an indent, as people read it too.
 */
const ResultFile = Schema.fromJsonString(Schema.JsonObject, {
  space: 1,
});

/**
 * Reads a result file.
 */
const decodeResultFile = Schema.decodeEffect(ResultFile);

/**
 * Writes a result file.
 */
const encodeResultFile = Schema.encodeEffect(ResultFile);

/**
 * The kind of a run as the names of its files begin: its title without its
 * article, in lower-case words joined by dashes (`capture`, `generator`).
 */
const kindOf = (title: string) => {
  return pipe(title, String.toLowerCase, String.replace(/^the /u, ''), String.replaceAll(/[^a-z0-9]+/gu, '-'));
};

/**
 * A moment as the names of a run's files hold it, in UTC to the second,
 * as the engine names the backups of its logs: `2026.12.22-00.36.12`.
 */
const stampOf = (moment: DateTime.Utc) => {
  return pipe(DateTime.formatIso(moment), String.slice(0, 19), String.replaceAll('-', '.'), String.replace('T', '-'), String.replaceAll(':', '.'));
};

/**
 * The file as one of an earlier run, none for a file that is no run's.
 */
const earlierFile = (file: string): Option.Option<EarlierFile> => {
  return pipe(
    String.match(file, RUN_FILE),
    Option.flatMap(([, run, moment]) => {
      return Option.all({
        moment: Option.fromUndefinedOr(moment),
        run: Option.fromUndefinedOr(run),
      });
    }),
    Option.map(({ moment, run }) => {
      return {
        file,
        moment,
        run,
      };
    }),
  );
};

/**
 * The newest runs first.
 */
const newestFirst = Order.mapInput(Order.flip(Order.String), ({ moment, run }: EarlierFile) => {
  return `${moment} ${run}`;
});

/**
 * The files, of those in the folder, of every run but the newest that keep theirs beside the one about to start.
 */
const outdatedFiles = (files: readonly string[]) => {
  const earlier = pipe(files, Array.map(earlierFile), Array.getSomes, Array.sort(newestFirst));

  const kept = pipe(
    earlier,
    Array.map(({ run }) => {
      return run;
    }),
    Array.dedupe,
    Array.take(RUNS_KEPT - 1),
  );

  return Array.filter(earlier, ({ run }) => {
    return !Array.contains(kept, run);
  });
};

/**
 * Removes the files of the runs before the last fifty from the folder, before the next run writes its own there. Its
 * turn on the engine line is the one thing that lets a run write here, so none of the older runs is still going. A
 * file that cannot be removed stays, and fails no run: the next one tries again.
 */
const pruneRunFiles = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = yield* fileSystem.readDirectory(folder);

  yield* Effect.partition(
    outdatedFiles(files),
    ({ file }) => {
      return fileSystem.remove(path.join(folder, file), {
        force: true,
      });
    },
    {
      concurrency: 'unbounded',
    },
  );
}, Effect.ignore());

/**
 * The log and the result file a run gives itself in the checkout's `Saved/Logs/Runs`, named after its kind,
 * the moment it starts and the process of the command line that starts it
 * (`capture-2026.12.22-00.36.12-4711.log`, with `.result.json` beside it), so that no other run writes them,
 * whichever checkout started it, and the commands read the run's own rather than the last one in the engine's
 * shared log folders, which every checkout's runs write to and which the engine rotates as a run starts. Makes
 * the folder first, since the engine writes a crash's result file without making one, and removes the files of
 * the runs before the last fifty. Fails with `RunFilesUnwritable`, naming the folder, where it cannot be made.
 */
export const runFilesOf = Effect.fn('runFilesOf')(function* (run: UnattendedRun) {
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
  yield* pruneRunFiles(runFiles);

  const files: RunFiles = {
    log: `${stem}.log`,
    result: `${stem}.result.json`,
  };

  return files;
});

/**
 * The run, writing its log and its result file where the given files are (`-ABSLOG=`, `-ResultFile=`).
 */
export const writingInto = (run: UnattendedRun, files: RunFiles): UnattendedRun => {
  return {
    ...run,
    args: [...run.args, `-ABSLOG=${files.log}`, `-ResultFile=${files.result}`],
  };
};

/**
 * Takes the markers out of a result file that has been read, nearly all of its 55 KB (one lists
 * every console variable set): nothing reads them there, and the run's log holds each as a `UE_RUN`
 * line. A file that is no result stays as the engine wrote it, since a failure sends its
 * reader to it. Whatever goes wrong here fails no run.
 */
export const dropMarkers = Effect.fn('dropMarkers')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(file);

  yield* decodeEngineResult(text);

  const result = yield* decodeResultFile(text);
  const shortened = yield* encodeResultFile(Record.remove(result, MARKERS));

  yield* fileSystem.writeFileString(file, shortened);
}, Effect.ignore());
