import { repositoryAt } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Option, Path, pipe, String } from 'effect';

import type { CheckContext } from '#src/features/check/model/check.ts';
import type { RepositoryDescription } from '#src/features/config/model/repository-description.ts';
import { trackedFilePaths, trackedFiles, untrackedFilePaths } from '#src/shared/api/tracked-files.ts';

/**
 * The names of the repository's projects: the folders directly below the layout's projects folder, sorted; none for a
 * repository without projects or without that folder.
 */
const projectNames = Effect.fnUntraced(function* (root: string, description: RepositoryDescription) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folder = Option.map(Option.fromUndefinedOr(description.layout.projects), (projects) => {
    return path.join(root, projects.folder);
  });

  if (Option.isNone(folder) || !(yield* fileSystem.exists(folder.value))) {
    return Array.empty<string>();
  }

  const entries = yield* fileSystem.readDirectoryEntries(folder.value);

  return pipe(
    entries,
    Array.flatMap(({ name, type }) => {
      if (type !== 'Directory') {
        return [];
      }

      return [name];
    }),
    Array.sort(String.Order),
  );
});

/**
 * What a run gives its Checks, read once: the run's configuration and its description of the repository, and the files
 * the configuration and the baseline live in, which the text files leave out.
 */
export interface ContextSources {
  /**
   * The absolute path of the baseline.
   */
  readonly baseline: string;
  /**
   * What the configuration says about the repository.
   */
  readonly description: RepositoryDescription;
  /**
   * The absolute paths of the configuration files of the `extend` chain.
   */
  readonly files: readonly string[];
}

/**
 * The check context of the repository at the root: its workspaces, its projects, the paths git tracks and those it
 * neither tracks nor ignores, and the tracked text files besides the configuration files and the baseline.
 */
export const checkContext = Effect.fn('checkContext')(function* (root: string, sources: ContextSources) {
  const path = yield* Path.Path;
  const repository = yield* repositoryAt(root);
  const projects = yield* projectNames(root, sources.description);
  const trackedPaths = yield* trackedFilePaths(root);
  const untrackedPaths = yield* untrackedFilePaths(root);

  const configFiles = Array.map(sources.files, (file) => {
    return path.relative(root, file);
  });

  const files = yield* trackedFiles(root, Array.difference(trackedPaths, [...configFiles, path.relative(root, sources.baseline)]));

  const context: CheckContext = {
    configFiles,
    description: sources.description,
    files,
    projects,
    root,
    trackedPaths,
    untrackedPaths,
    workspaces: repository.workspaces,
  };

  return context;
});
