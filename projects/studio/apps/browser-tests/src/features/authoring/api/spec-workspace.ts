import { Effect, FileSystem, Path } from 'effect';

import type { FileAccess } from '#src/features/claude/model/file-access.ts';
import { packagePath, repositoryPath } from '#src/shared/lib/package-paths.ts';

/**
 * Folder of this package that holds the throwaway specs of runs and what the browser kept of them, one folder of its
 * own per run. Git ignores it and a run removes its folder when it ends, so no generated spec is ever committed.
 */
const GENERATED_SPECS = 'generated-specs';

/**
 * The prefix of the folder each acquisition of the workspace gets inside `generated-specs`.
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
 * Removes the folder of a run, as a best effort: a folder that is already gone is fine (`force` covers it), and any
 * other failure (a permission failure, a busy file) is logged as `spec_workspace_not_removed` and dropped, so a
 * leftover folder never changes the run's result or hides its failure. Git ignores it, but no later run removes it
 * (each removes only its own), so it stays until deleted by hand; the log line names it.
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
 * The workspace of a run, for as long as the calling scope lives: a fresh folder inside `generated-specs`, so runs (and
 * test files running in parallel) never share one. Specs must live inside this package: only there do
 * `@playwright/test` and the package's own modules resolve. The folder is removed when the scope closes, whatever
 * the run's outcome.
 */
export const specWorkspace = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const generated = yield* packagePath(GENERATED_SPECS);
  const checkout = yield* repositoryPath;
  const packageRoot = yield* packagePath('.');

  yield* fileSystem.makeDirectory(generated, {
    recursive: true,
  });

  const folder = yield* Effect.acquireRelease(
    fileSystem.makeTempDirectory({
      directory: generated,
      prefix: RUN_FOLDER_PREFIX,
    }),
    (created) => {
      return removeFolder(fileSystem, created);
    },
  );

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
