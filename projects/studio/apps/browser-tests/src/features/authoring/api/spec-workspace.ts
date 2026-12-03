import { Effect, FileSystem, Path } from 'effect';

import type { FileAccess } from '#src/features/claude/model/file-access.ts';
import { packagePath, repositoryPath } from '#src/shared/lib/package-paths.ts';

/**
 * Folder of this package that holds the throwaway specs of a run and what the browser kept of them. Git ignores it
 * and a run removes it when it ends, so no generated spec is ever committed.
 */
const GENERATED_SPECS = 'generated-specs';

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
 * Removes the folder of a run. A folder that is already gone is fine (`force` covers it too); any other failure (a
 * permission failure) is a defect of the release, so it reaches the run's cause instead of being swallowed.
 */
const removeFolder = (fileSystem: FileSystem.FileSystem, folder: string) => {
  return fileSystem
    .remove(folder, {
      force: true,
      recursive: true,
    })
    .pipe(
      Effect.catchReason('PlatformError', 'NotFound', () => {
        return Effect.void;
      }),
      Effect.orDie,
    );
};

/**
 * The workspace of a run, for as long as the calling scope lives. Specs must live inside this package: only there do
 * `@playwright/test` and the package's own modules resolve. The folder is removed when the scope closes, whatever
 * the run's outcome.
 */
export const specWorkspace = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* packagePath(GENERATED_SPECS);
  const checkout = yield* repositoryPath;
  const packageRoot = yield* packagePath('.');

  yield* Effect.acquireRelease(
    fileSystem.makeDirectory(folder, {
      recursive: true,
    }),
    () => {
      return removeFolder(fileSystem, folder);
    },
  );

  const workspace: SpecWorkspace = {
    access: {
      checkout,
      scratch: folder,
    },
    folder,
    packagePath: GENERATED_SPECS,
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
