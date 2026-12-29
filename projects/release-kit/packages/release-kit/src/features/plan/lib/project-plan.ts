import { Array, Effect, Function } from 'effect';

import { feedingNotices } from '#src/features/check/lib/feeding-notices.ts';
import { type LoadedConfig, loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import { filledNameProblems } from '#src/features/config/model/filled-name-problems.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { observeProject } from '#src/features/observe/lib/observe-project.ts';
import type { ObservedState } from '#src/features/observe/model/observed-state.ts';
import { partitionedChangesets, pendingBumps } from '#src/features/plan/lib/partitioned-changesets.ts';
import { eventProblems } from '#src/features/plan/model/deploy-request.ts';
import { PlanRefused } from '#src/features/plan/model/plan-failures.ts';
import { firstPrereleaseProblems } from '#src/features/plan/model/prerelease-train.ts';
import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { emptyPlan, planReleases } from '#src/features/plan/model/release-plan.ts';
import { repositoryWorkspaces } from '#src/features/workspaces/api/workspace-manifests.ts';
import { targetWorkspaces } from '#src/features/workspaces/lib/target-workspaces.ts';
import { currentRepository } from '#src/shared/api/current-repository.ts';
import { Runner } from '#src/shared/api/runner.ts';

/**
 * The release plan of the Project whose configuration `--config` names: the configuration is loaded and
 * checked, each target's workspace found (an npm target's manifest must name the repository), the
 * repository's shared `.changeset/` partitioned across its Projects (refusing what makes it ambiguous,
 * noticing a changeset of no Project), a notice written for each target whose feeding workspaces changed
 * since its last release with no pending changeset covering it, and the plan derived from the state observed,
 * with the configuration it was planned for. It observes nothing, so the plan is empty: the plan of a run is
 * `job plan`'s, over the run's event ({@link observedProjectPlan}); every failure comes before anything runs.
 */
export const projectPlan = Effect.fn('projectPlan')(function* (configFlag: string) {
  const loaded = yield* loadReleaseConfig(configFlag);
  const repository = yield* currentRepository;
  const runner = yield* Runner;

  yield* targetWorkspaces(loaded.file, loaded.config, repository);

  const partitioned = yield* partitionedChangesets(loaded);

  yield* Effect.forEach(partitioned.notices, runner.notice, {
    concurrency: 1,
    discard: true,
  });
  yield* feedingNotices(loaded, partitioned);

  return {
    config: loaded.config,
    plan: emptyPlan(loaded.config),
  };
});

/**
 * Fails the plan of a run whose event no lane accepts, or whose manual-run deployment is refused
 * ({@link eventProblems}), if there are such problems.
 */
const refuseEvent = (project: string, problems: readonly string[]) => {
  return Array.match(problems, {
    onEmpty: Function.constant(Effect.void),
    onNonEmpty: (found) => {
      return Effect.fail(
        PlanRefused.make({
          fix: 'Start the run with an event a lane of the configuration takes (its `source`), and deploy only a published release the lane accepts: check the manual run’s `target`, `version` and `lane` inputs.',
          message: `release-kit cannot plan ${project}'s run: ${Array.join(found, '; ')}.`,
        }),
      );
    },
  });
};

/**
 * Fails the plan of a Project in a prerelease train with the problems of its observed targets
 * ({@link firstPrereleaseProblems}), if there are any.
 */
const refuseTrain = (project: string, problems: readonly string[]) => {
  return Array.match(problems, {
    onEmpty: Function.constant(Effect.void),
    onNonEmpty: (found) => {
      return Effect.fail(
        PlanRefused.make({
          fix: 'Release a stable version of each package named first, or end the train by removing `prerelease` from the configuration, then run release-kit again.',
          message: `release-kit cannot plan ${project}'s prerelease train: ${Array.join(found, '; ')}.`,
        }),
      );
    },
  });
};

/**
 * The plan of a Project ({@link planReleases}), refused where it releases a version whose release files' names do not
 * hold with the version filled in ({@link filledNameProblems}), which the configuration could not show as it loaded.
 */
const namedPlan = (config: ReleaseConfig, state: ObservedState, event: ReleaseEvent) => {
  const plan = planReleases(config, state, event);

  const problems = Array.flatMap(plan.fileReleases, (release) => {
    return Array.map(filledNameProblems(config, release), (problem) => {
      return `at ${release.version}, ${problem}`;
    });
  });

  return Array.match(problems, {
    onEmpty: Function.constant(Effect.succeed(plan)),
    onNonEmpty: (found) => {
      return Effect.fail(
        PlanRefused.make({
          fix: 'Correct what is named in the configuration, then release again.',
          message: `release-kit cannot release ${config.name}'s files: ${Array.join(found, '; ')}.`,
        }),
      );
    },
  });
};

/**
 * A loaded Project, observed through the platform services, with the workspaces its pending
 * changesets bump ({@link pendingBumps}), and planned for the event that started the run: its
 * configuration and its file, the repository root and workspaces, each target with its workspace,
 * and the plan. An event no lane accepts, a manual run's refused deployment, and a prerelease train
 * whose npm target has no stable version on the registry are refused before anything is planned, and
 * a plan that releases files under names that do not hold at their version is refused as a whole.
 */
export const observedPlanOf = Effect.fn('observedPlanOf')(function* (loaded: LoadedConfig, event: ReleaseEvent) {
  const { config, file } = loaded;
  const repository = yield* currentRepository;
  const targets = yield* targetWorkspaces(file, config, repository);
  const { root, workspaces } = yield* repositoryWorkspaces(file);
  const bumped = yield* pendingBumps(loaded, root);

  const state = yield* observeProject(config, targets, {
    bumped,
    read: 'required',
  });

  yield* refuseEvent(config.name, eventProblems(config, state, event));
  yield* refuseTrain(config.name, firstPrereleaseProblems(config, state));

  return {
    config,
    file,
    plan: yield* namedPlan(config, state, event),
    root,
    targets,
    workspaces,
  };
});

/**
 * The Project whose configuration `--config` names, loaded, observed and planned for the event that started the run
 * ({@link observedPlanOf}). Every stage starts here, re-planning its own slice from fresh state.
 */
export const observedProjectPlan = Effect.fn('observedProjectPlan')(function* (configFlag: string, event: ReleaseEvent) {
  const loaded = yield* loadReleaseConfig(configFlag);

  return yield* observedPlanOf(loaded, event);
});
