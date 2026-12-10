import { ownProcessId, signalProcess } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Number, Option, Path, pipe, String } from 'effect';

import type { FileAccess } from '#src/features/claude/model/file-access.ts';
import { packagePath, repositoryPath } from '#src/shared/lib/package-paths.ts';

/**
 * Folder of this package that holds the throwaway specs of runs and what the browser kept of them, one folder of its
 * own per run. Git ignores it and a run removes its folder when it ends, so no generated spec is ever committed.
 */
const GENERATED_SPECS = 'generated-specs';

/**
 * The prefix of the folder each acquisition of the workspace gets inside `generated-specs`, before the id of the
 * process that made it: `run-<process id>-<random>`, so a later run can tell a folder of a live run from one a killed
 * run left.
 */
const RUN_FOLDER_PREFIX = 'run-';

/**
 * Where a run keeps its throwaway files: the folder, the path of the folder inside this package, which Playwright
 * names specs by, this package's root, which that path is relative to, and what Claude may read and write while it
 * authors them.
 */
export interface SpecWorkspace {
  readonly access: FileAccess;
  readonly folder: string;
  readonly packagePath: string;
  readonly packageRoot: string;
}

/**
 * The process id a run folder's name carries, none for a name of another form (a folder an older version made, which
 * carries none, or one that is no run's).
 */
const owner = (name: string) => {
  return pipe(
    name,
    String.match(/^run-(\d+)-/u),
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
    Option.flatMap(Number.parse),
  );
};

/**
 * Whether a run folder is over: its name carries no process id, or the process with that id no longer exists. A
 * process whose existence cannot be told (`refused`) counts as alive.
 */
const isOver = Effect.fnUntraced(function* (name: string) {
  const id = owner(name);

  if (Option.isNone(id)) {
    return true;
  }

  const outcome = yield* signalProcess({
    group: false,
    id: id.value,
    signal: 'probe',
  });

  return outcome === 'gone';
});

/**
 * Removes the folder of a run, as a best effort: a folder that is already gone is fine (`force` covers it), and any
 * other failure (a permission failure, a busy file) is logged as `spec_workspace_not_removed` and dropped, so a
 * leftover folder never changes the run's result or hides its failure. Git ignores it, and the next run sweeps it
 * once its process is gone (`sweepStale`); the log line names it.
 */
const removeFolder = (fileSystem: FileSystem.FileSystem, folder: string) => {
  return fileSystem
    .remove(folder, {
      force: true,
      recursive: true,
    })
    .pipe(
      Effect.tapError((error) => {
        return Effect.logWarning('spec_workspace_not_removed').pipe(
          Effect.annotateLogs({
            folder,
            reason: error.reason._tag,
          }),
        );
      }),
      Effect.ignore,
    );
};

/**
 * Removes the `run-*` folders of runs that are over: those whose process no longer exists (a run killed by `SIGKILL`
 * or an out-of-memory kill never ran its finalizer) and those that name no process (`isOver`). A process that exists
 * keeps its folder, so a run in progress, in this process or another, is never touched. A process id the system
 * reuses for another process keeps a folder it should not, until that process ends.
 */
const sweepStale = Effect.fnUntraced(function* (generated: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = yield* fileSystem.readDirectory(generated);

  yield* Effect.forEach(
    Array.filter(names, String.startsWith(RUN_FOLDER_PREFIX)),
    (name) => {
      return Effect.when(removeFolder(fileSystem, path.join(generated, name)), isOver(name));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * A fresh folder for this run inside `generated`, removed when the scope closes, made after the folders of runs that are
 * over have been swept.
 */
const runFolder = Effect.fnUntraced(function* (generated: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const processId = yield* ownProcessId;

  yield* fileSystem.makeDirectory(generated, {
    recursive: true,
  });

  yield* sweepStale(generated).pipe(
    Effect.tapError((error) => {
      return Effect.logWarning('spec_workspace_sweep_failed').pipe(
        Effect.annotateLogs({
          folder: generated,
          reason: error.reason._tag,
        }),
      );
    }),
    Effect.ignore,
  );

  return yield* Effect.acquireRelease(
    fileSystem.makeTempDirectory({
      directory: generated,
      prefix: `${RUN_FOLDER_PREFIX}${processId}-`,
    }),
    (created) => {
      return removeFolder(fileSystem, created);
    },
  );
});

/**
 * The workspace of a run, for as long as the calling scope lives: a fresh folder inside `generated-specs`, so runs (and
 * test files running in parallel) never share one. Specs must live inside this package: only there do
 * `@playwright/test` and the package's own modules resolve. The folder is removed when the scope closes, whatever
 * the run's outcome, and a folder a killed run left is removed at the start, before this run's folder is made.
 */
export const specWorkspace = Effect.gen(function* () {
  const path = yield* Path.Path;
  const generated = yield* packagePath(GENERATED_SPECS);
  const checkout = yield* repositoryPath;
  const packageRoot = yield* packagePath('.');

  const folder = yield* runFolder(generated);

  const workspace: SpecWorkspace = {
    access: {
      checkout,
      scratch: folder,
    },
    folder,
    packagePath: path.join(GENERATED_SPECS, path.basename(folder)),
    packageRoot,
  };

  return workspace;
});

/**
 * Writes a spec into the workspace under a file name and returns its path inside this package.
 */
export const writeSpec = Effect.fnUntraced(function* (workspace: SpecWorkspace, name: string, source: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.writeFileString(path.join(workspace.folder, name), source);

  return path.join(workspace.packagePath, name);
});
