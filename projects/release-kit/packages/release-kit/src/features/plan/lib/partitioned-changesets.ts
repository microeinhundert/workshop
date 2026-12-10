import { Array, Effect, Function, Option, Path, Predicate, String, Struct } from 'effect';

import type { LoadedConfig } from '#src/features/config/lib/config-loading.ts';
import { projectWorkspaces, repositoryProjects } from '#src/features/plan/lib/repository-projects.ts';
import { bumpProblems, outsideNotices, planPartitionProblems, projectChangesets, type ProjectVersioning, type ProjectWorkspaces } from '#src/features/plan/model/changeset-partition.ts';
import { followsProblems } from '#src/features/plan/model/follow-on.ts';
import { PlanRefused } from '#src/features/plan/model/plan-failures.ts';
import { preJsonProblems } from '#src/features/plan/model/prerelease-train.ts';
import { repositoryWorkspaces } from '#src/features/workspaces/api/workspace-manifests.ts';
import { Changesets, type VersionRequest } from '#src/shared/api/changesets.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';

/**
 * Fails the plan of a Project with the given problems of its shared `.changeset/`, if there are any.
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
 * Fails the plan of a Project while `.changeset/pre.json` puts the repository in Changesets' own pre mode
 * ({@link preJsonProblems}).
 */
const refusePreMode = Effect.fn('refusePreMode')(function* (root: string, project: string) {
  const changesets = yield* Changesets;
  const preState = yield* changesets.preState(root);

  return yield* Array.match(preJsonProblems(preState), {
    onEmpty: Function.constant(Effect.void),
    onNonEmpty: (found) => {
      return Effect.fail(
        PlanRefused.make({
          fix: 'Delete `.changeset/pre.json` and set `prerelease` in the configuration of the Project the train is for, then run release-kit again.',
          message: `release-kit cannot plan ${project}: ${Array.join(found, '; ')}.`,
        }),
      );
    },
  });
});

/**
 * Whether a changeset is one a prerelease train already consumed, under `.changeset/pre/`.
 */
const isConsumedByTrain = (changeset: PendingChangeset) => {
  return String.startsWith(changeset.id, 'pre/');
};

/**
 * The pending changesets of the repository's `.changeset/`, refused while `.changeset/pre.json` puts it in Changesets'
 * own pre mode ({@link refusePreMode}).
 */
const pendingOutsidePreMode = Effect.fn('pendingOutsidePreMode')(function* (root: string, project: string) {
  const changesets = yield* Changesets;

  yield* refusePreMode(root, project);

  return yield* changesets.pending(root);
});

/**
 * The changesets of a Project a version request names: in a prerelease train, without those the train already
 * consumed under `.changeset/pre/`, which Changesets' pre mode leaves out; outside one, those included, so that ending
 * a train versions them at their stable version.
 */
const requestedChangesets = (own: readonly PendingChangeset[], prerelease: Option.Option<string>) => {
  if (Option.isNone(prerelease)) {
    return own;
  }

  return Array.filter(own, Predicate.not(isConsumedByTrain));
};

/**
 * The Project of a loaded configuration as it is versioned, in its prerelease train while one runs.
 */
export const projectVersioning = (project: ProjectWorkspaces, loaded: LoadedConfig): ProjectVersioning => {
  return {
    prerelease: Option.fromUndefinedOr(loaded.config.prerelease),
    project,
  };
};

/**
 * The request to version a Project's changesets out of the pending ones, in its prerelease train while one runs.
 */
export const versionRequest = (versioning: ProjectVersioning, pending: readonly PendingChangeset[]): VersionRequest => {
  return {
    changesets: requestedChangesets(projectChangesets(versioning.project, pending), versioning.prerelease),
    prerelease: versioning.prerelease,
  };
};

/**
 * The version bumps of a request; none, without asking Changesets, when no changeset names a package, so that a
 * repository without Changesets plans nothing to version.
 */
export const bumpsOf = (changesets: (typeof Changesets)['Service'], root: string, request: VersionRequest) => {
  const names = Array.some(request.changesets, (changeset) => {
    return Array.isReadonlyArrayNonEmpty(changeset.releases);
  });

  if (!names) {
    return Effect.succeed([]);
  }

  return changesets.bumps(root, request);
};

/**
 * Fails the plan of a Project whose `follows` entries name no other Project's target feeding the follower
 * ({@link followsProblems}).
 */
const refuseFollows = (project: string, problems: readonly string[]) => {
  return Array.match(problems, {
    onEmpty: Function.constant(Effect.void),
    onNonEmpty: (found) => {
      return Effect.fail(
        PlanRefused.make({
          fix: 'Make each `follows` entry name a target of another Project that the follower ships with, or remove it, then run release-kit again.',
          message: `release-kit cannot plan ${project}, since its \`follows\` entries do not hold: ${Array.join(found, '; ')}.`,
        }),
      );
    },
  });
};

/**
 * The repository a Project is versioned in: its root, every Project of it, and the Project being versioned.
 */
interface VersionedRepository {
  readonly projects: readonly ProjectWorkspaces[];
  readonly root: string;
  readonly versioning: ProjectVersioning;
}

/**
 * Fails the plan of a Project whose request to version bumps a package outside its targets ({@link bumpProblems}):
 * the request of its own changesets, and again with the follow-on changesets the release pull request adds.
 */
export const refuseBumps = Effect.fn('refuseBumps')(function* ({ projects, root, versioning }: VersionedRepository, request: VersionRequest) {
  const changesets = yield* Changesets;
  const bumps = yield* bumpsOf(changesets, root, request);

  yield* refuseOn(versioning.project.name, bumpProblems(projects, versioning, bumps));
});

/**
 * The changesets a Project's release pull request consumes, read from the repository's shared `.changeset/`, with the
 * repository's root, its workspaces and every pending changeset: its own and every empty one, as a request to version
 * them, in its prerelease train while one runs. The plan refuses, naming each problem, Changesets' own pre mode
 * (`.changeset/pre.json`), what makes the shared folder ambiguous across every Project of the repository (a changeset
 * spanning two Projects, a workspace in two Projects, a duplicate name) and a dependent
 * bump of its changesets that leaves its targets, and first a `follows` entry that names no other Project's target
 * feeding the follower. A changeset naming a package no Project ships stays pending, with a notice for the plan to
 * write (`notices`).
 */
export const partitionedChangesets = Effect.fn('partitionedChangesets')(function* (loaded: LoadedConfig) {
  const { root, workspaces } = yield* repositoryWorkspaces(loaded.file);
  const { others, project, projects } = yield* repositoryProjects(root, workspaces, loaded);

  const otherConfigs = Array.map(others, (other) => {
    return other.config;
  });

  yield* refuseFollows(project.name, followsProblems(loaded.config, otherConfigs, workspaces));

  const pending = yield* pendingOutsidePreMode(root, project.name);

  yield* refuseOn(project.name, planPartitionProblems(projects, pending));

  const versioning = projectVersioning(project, loaded);
  const request = versionRequest(versioning, pending);

  yield* refuseBumps(
    {
      projects,
      root,
      versioning,
    },
    request,
  );

  return {
    ...request,
    notices: outsideNotices(projects, pending),
    others: otherConfigs,
    pending,
    projects,
    root,
    versioning,
    workspaces,
  };
});

/**
 * The workspaces of a Project its pending changesets bump, as its release pull request versions them: its own
 * changesets ({@link versionRequest}), read without loading the other Projects, so that a sibling's broken
 * configuration never stops a release (a changeset or `.changeset/config.json` Changesets cannot read still does, as it
 * stops the plan job). The plan holds a new version of each back until that pull request is merged.
 */
export const pendingBumps = Effect.fn('pendingBumps')(function* (loaded: LoadedConfig, root: string) {
  const changesets = yield* Changesets;
  const path = yield* Path.Path;
  const pending = yield* changesets.pending(root);
  const request = versionRequest(projectVersioning(projectWorkspaces(path, root)(loaded), loaded), pending);
  const bumps = yield* bumpsOf(changesets, root, request);

  return Array.map(bumps, Struct.get('name'));
});
