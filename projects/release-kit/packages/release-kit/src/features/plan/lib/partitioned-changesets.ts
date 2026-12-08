import { Array, Effect, Function, Option } from 'effect';

import type { LoadedConfig } from '#src/features/config/lib/config-loading.ts';
import { repositoryProjects } from '#src/features/plan/lib/repository-projects.ts';
import { bumpProblems, partitionProblems, projectChangesets } from '#src/features/plan/model/changeset-partition.ts';
import { PlanRefused } from '#src/features/plan/model/plan-failures.ts';
import { repositoryWorkspaces } from '#src/features/workspaces/api/workspace-manifests.ts';
import { Changesets, type VersionRequest } from '#src/shared/api/changesets.ts';

/**
 * Fails the plan of a Project with the given problems, if there are any.
 */
const refuseOn = (project: string, problems: readonly string[]) => {
  return Array.match(problems, {
    onEmpty: Function.constant(Effect.void),
    onNonEmpty: (found) => {
      return Effect.fail(
        PlanRefused.make({
          fix: "Correct each problem as it says, so that every pending changeset belongs to one Project's targets, then run release-kit again.",
          message: `release-kit cannot plan ${project}, since the repository's shared \`.changeset/\` is ambiguous: ${Array.join(found, '; ')}.`,
        }),
      );
    },
  });
};

/**
 * The version bumps of a request; none, without asking Changesets, when no changeset names a package, so that a
 * repository without Changesets plans nothing to version.
 */
const bumpsOf = (changesets: (typeof Changesets)['Service'], root: string, request: VersionRequest) => {
  const names = Array.some(request.changesets, (changeset) => {
    return Array.isReadonlyArrayNonEmpty(changeset.releases);
  });

  if (!names) {
    return Effect.succeed([]);
  }

  return changesets.bumps(root, request);
};

/**
 * The changesets a Project's release pull request consumes, read from the repository's shared `.changeset/`, with the
 * repository's root: its own and every empty one, as a request to version them, in its prerelease train while one runs.
 * The plan refuses, naming each problem, what makes the shared folder ambiguous across every Project of the repository
 * (a changeset spanning two Projects or naming a package none ships, a workspace in two Projects, a duplicate name) and
 * a dependent bump of its changesets that leaves its targets.
 */
export const partitionedChangesets = Effect.fn('partitionedChangesets')(function* (loaded: LoadedConfig) {
  const changesets = yield* Changesets;
  const { root, workspaces } = yield* repositoryWorkspaces(loaded.file);
  const { project, projects } = yield* repositoryProjects(root, workspaces, loaded);
  const pending = yield* changesets.pending(root);

  yield* refuseOn(project.name, partitionProblems(projects, pending));

  const request: VersionRequest = {
    changesets: projectChangesets(project, pending),
    prerelease: Option.fromUndefinedOr(loaded.config.prerelease),
  };

  const bumps = yield* bumpsOf(changesets, root, request);

  yield* refuseOn(project.name, bumpProblems(projects, project, bumps));

  return {
    ...request,
    root,
  };
});
