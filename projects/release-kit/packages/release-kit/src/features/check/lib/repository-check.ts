import { Array, Effect, Function, Path } from 'effect';

import { changesSince } from '#src/features/check/lib/feeding-changes.ts';
import { CheckFailed } from '#src/features/check/model/check-failures.ts';
import { type CheckedTarget, uncoveredProblem, uncoveredTargets } from '#src/features/check/model/feeding-coverage.ts';
import type { LoadedConfig } from '#src/features/config/lib/config-loading.ts';
import { bumpsOf, projectVersioning, versionRequest } from '#src/features/plan/lib/partitioned-changesets.ts';
import { projectWorkspaces, repositoryConfigs } from '#src/features/plan/lib/repository-projects.ts';
import { bumpProblems, partitionProblems, type ProjectWorkspaces } from '#src/features/plan/model/changeset-partition.ts';
import { folderRepository } from '#src/features/workspaces/api/workspace-manifests.ts';
import { workspaceOf } from '#src/features/workspaces/lib/target-workspaces.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import { feedingWorkspaces } from '#src/features/workspaces/model/workspace-graph.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';

/**
 * The repository as the check reads it once: its root and workspaces, every Project's configuration (and the Project as
 * the changeset partition sees it, in the same order) and the pending changesets.
 */
interface CheckedRepository {
  readonly configs: readonly LoadedConfig[];
  readonly pending: readonly PendingChangeset[];
  readonly projects: readonly ProjectWorkspaces[];
  readonly root: string;
  readonly workspaces: readonly Workspace[];
}

/**
 * The repository a folder lies in, read for the check.
 */
const checkedRepository = Effect.fn('checkedRepository')(function* (folder: string) {
  const changesets = yield* Changesets;
  const path = yield* Path.Path;
  const { root, workspaces } = yield* folderRepository(folder);
  const configs = yield* repositoryConfigs(root, workspaces);
  const pending = yield* changesets.pending(root);

  const repository: CheckedRepository = {
    configs,
    pending,
    projects: Array.map(configs, projectWorkspaces(path, root)),
    root,
    workspaces,
  };

  return repository;
});

/**
 * The targets of a Project's configuration as the feeding-workspace check sees them; a target whose workspace the
 * repository does not have fails, naming it.
 */
const checkedTargets = (workspaces: readonly Workspace[]) => {
  return (loaded: LoadedConfig) => {
    return Effect.forEach(
      loaded.config.targets,
      (target) => {
        return Effect.map(workspaceOf(workspaces, target), (): CheckedTarget => {
          return {
            feeding: feedingWorkspaces(workspaces, target),
            follows: target.follows ?? [],
            ignore: target.ignore ?? [],
            project: loaded.config.name,
            workspace: target.workspace,
          };
        });
      },
      {
        concurrency: 1,
      },
    );
  };
};

/**
 * The dependent bumps across Projects that versioning each Project's changesets would make, one message each.
 */
const dependentBumpProblems = Effect.fn('dependentBumpProblems')(function* (repository: CheckedRepository) {
  const changesets = yield* Changesets;

  const problems = yield* Effect.forEach(
    Array.zip(repository.configs, repository.projects),
    ([loaded, project]) => {
      const versioning = projectVersioning(project, loaded);

      return Effect.map(bumpsOf(changesets, repository.root, versionRequest(versioning, repository.pending)), (bumps) => {
        return bumpProblems(repository.projects, versioning, bumps);
      });
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatten(problems);
});

/**
 * What makes the shared `.changeset/` ambiguous across the repository's Projects; a dependent bump is only asked of
 * Changesets once every changeset names packages one Project ships.
 */
const changesetProblems = Effect.fn('changesetProblems')(function* (repository: CheckedRepository) {
  const partition = partitionProblems(repository.projects, repository.pending);

  if (Array.isReadonlyArrayNonEmpty(partition)) {
    return partition;
  }

  return yield* dependentBumpProblems(repository);
});

/**
 * Every target of the repository, and the problem of each whose feeding workspaces changed since the base with no
 * pending changeset covering it.
 */
const feedingProblems = Effect.fn('feedingProblems')(function* (repository: CheckedRepository, base: string) {
  const perProject = yield* Effect.forEach(repository.configs, checkedTargets(repository.workspaces), {
    concurrency: 1,
  });

  const targets = Array.flatten(perProject);
  const changed = yield* changesSince(repository.root, base, repository.workspaces);

  const uncovered = uncoveredTargets(targets, {
    changed,
    pending: repository.pending,
    workspaces: repository.workspaces,
  });

  return {
    problems: Array.map(uncovered, uncoveredProblem),
    targets,
  };
});

/**
 * Fails the check with the given problems, if there are any.
 */
const failOn = (problems: readonly string[]) => {
  return Array.match(problems, {
    onEmpty: Function.constant(Effect.void),
    onNonEmpty: (found) => {
      return Effect.fail(
        CheckFailed.make({
          fix: 'Correct each problem as it says, commit and push; the check runs again on the pull request.',
          message: `release-kit's pull request check found ${found.length} problem(s): ${Array.join(found, '; ')}.`,
        }),
      );
    },
  });
};

/**
 * The repository-wide pull request check, run in a folder of the repository against the pull request's base (a commit
 * or ref): over every Project's configuration in the repository, it fails on what makes the shared `.changeset/`
 * ambiguous (a changeset spanning two Projects or naming a package no Project ships, a workspace in two Projects, two
 * Projects of one name, a dependent bump across Projects) and on each target whose feeding workspaces the pull request
 * changed with no pending changeset covering it, what versioning wrote left out. It gives how many Projects and
 * targets it checked.
 */
export const repositoryCheck = Effect.fn('repositoryCheck')(function* (folder: string, base: string) {
  const repository = yield* checkedRepository(folder);
  const changesets = yield* changesetProblems(repository);
  const feeding = yield* feedingProblems(repository, base);

  yield* failOn([...changesets, ...feeding.problems]);

  return {
    projects: repository.configs.length,
    targets: feeding.targets.length,
  };
});
