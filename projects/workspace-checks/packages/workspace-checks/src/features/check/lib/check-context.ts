import { repositoryAt } from '@microeinhundert/workspaces';
import { Array, Effect, Path, pipe, Predicate, Result, String } from 'effect';

import type { CheckContext } from '#src/features/check/model/check.ts';
import type { RepositoryDescription } from '#src/features/config/model/repository-description.ts';
import { textFiles, trackedFilePaths, untrackedFilePaths } from '#src/shared/api/tracked-files.ts';

/**
 * The names of the repository's projects: the folders directly below the layout's projects folder that hold a file git
 * tracks, sorted, so a leftover folder of ignored or untracked files is none; none for a repository without projects.
 */
const projectNames = (description: RepositoryDescription, trackedPaths: readonly string[]) => {
  const { projects } = description.layout;

  if (Predicate.isUndefined(projects)) {
    return Array.empty<string>();
  }

  const prefix = `${String.replace(projects.folder, /\/+$/u, '')}/`;

  return pipe(
    trackedPaths,
    Array.filterMap((tracked) => {
      if (!String.startsWith(tracked, prefix)) {
        return Result.failVoid;
      }

      const [name, ...rest] = pipe(tracked, String.slice(prefix.length), String.split('/'));

      if (!Array.isReadonlyArrayNonEmpty(rest)) {
        return Result.failVoid;
      }

      return Result.succeed(name);
    }),
    Array.dedupe,
    Array.sort(String.Order),
  );
};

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
 * neither tracks nor ignores, and the text files among both besides the configuration files and the baseline.
 */
export const checkContext = Effect.fn('checkContext')(function* (root: string, sources: ContextSources) {
  const path = yield* Path.Path;
  const repository = yield* repositoryAt(root);
  const trackedPaths = yield* trackedFilePaths(root);
  const projects = projectNames(sources.description, trackedPaths);
  const untrackedPaths = yield* untrackedFilePaths(root);

  const configFiles = Array.map(sources.files, (file) => {
    return path.relative(root, file);
  });

  const baselineFile = path.relative(root, sources.baseline);
  const files = yield* textFiles(root, Array.difference([...trackedPaths, ...untrackedPaths], [...configFiles, baselineFile]));

  const context: CheckContext = {
    baselineFile,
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
