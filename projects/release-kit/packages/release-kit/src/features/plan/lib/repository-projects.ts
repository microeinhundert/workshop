import { Array, Effect, FileSystem, Order, Path, String } from 'effect';

import { type LoadedConfig, loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import type { ProjectWorkspaces } from '#src/features/plan/model/changeset-partition.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import { WorkspaceNotFound } from '#src/features/workspaces/model/workspace-failures.ts';

/**
 * The file name of a Project's configuration.
 */
const CONFIG_FILE = 'release.config.ts';

/**
 * Projects in the order of their configuration files, so that a problem reads the same from every Project's run.
 */
const BY_FILE = Order.mapInput(String.Order, (project: ProjectWorkspaces) => {
  return project.file;
});

/**
 * The configuration files of the repository's Projects: a `release.config.ts` at the root or in a workspace's folder,
 * where a Project's configuration sits at the root of what it releases.
 */
const configFiles = Effect.fn('configFiles')(function* (root: string, workspaces: readonly Workspace[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const candidates = Array.dedupe([
    path.join(root, CONFIG_FILE),
    ...Array.map(workspaces, (workspace) => {
      return path.join(root, workspace.folder, CONFIG_FILE);
    }),
  ]);

  return yield* Effect.filter(candidates, (file) => {
    return fileSystem.exists(file).pipe(
      Effect.mapError((error) => {
        return WorkspaceNotFound.make({
          fix: "Make the repository's workspace folders readable by the user running release-kit.",
          message: `The repository's release configurations could not be listed: ${error.message}.`,
        });
      }),
    );
  });
});

/**
 * A loaded configuration as the changeset partition sees its Project: its name, its file relative to the root and the
 * package names of its targets' workspaces.
 */
export const projectWorkspaces = (path: Path.Path, root: string) => {
  return ({ config, file }: LoadedConfig): ProjectWorkspaces => {
    return {
      file: path.relative(root, file),
      name: config.name,
      workspaces: Array.map(config.targets, (target) => {
        return target.workspace;
      }),
    };
  };
};

/**
 * Every Project's configuration in the repository, each loaded and checked, in the order of their files: the
 * repository-wide check runs over them all, with no `--config` of its own.
 */
export const repositoryConfigs = Effect.fn('repositoryConfigs')(function* (root: string, workspaces: readonly Workspace[]) {
  const found = yield* configFiles(root, workspaces);

  return yield* Effect.forEach(Array.sort(found, String.Order), loadReleaseConfig, {
    concurrency: 1,
  });
});

/**
 * The Project of the given configuration and every Project of the repository it lies in, as the changeset partition
 * sees them: each found configuration loaded and checked, the given one among them wherever it sits, each by its file
 * relative to the root; and the other Projects' loaded configurations, whose targets a `follows` entry names.
 */
export const repositoryProjects = Effect.fn('repositoryProjects')(function* (root: string, workspaces: readonly Workspace[], current: LoadedConfig) {
  const path = yield* Path.Path;
  const found = yield* configFiles(root, workspaces);

  const others = Array.filter(found, (file) => {
    return file !== current.file;
  });

  const loaded = yield* Effect.forEach(others, loadReleaseConfig, {
    concurrency: 1,
  });

  const toProject = projectWorkspaces(path, root);

  return {
    others: loaded,
    project: toProject(current),
    projects: Array.sort(Array.map([current, ...loaded], toProject), BY_FILE),
  };
});
