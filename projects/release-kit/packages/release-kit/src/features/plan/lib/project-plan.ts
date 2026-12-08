import { Effect } from 'effect';

import { loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import { observeProject } from '#src/features/observe/lib/observe-project.ts';
import { partitionedChangesets } from '#src/features/plan/lib/partitioned-changesets.ts';
import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { emptyPlan, planReleases } from '#src/features/plan/model/release-plan.ts';
import { repositoryWorkspaces } from '#src/features/workspaces/api/workspace-manifests.ts';
import { targetWorkspaces } from '#src/features/workspaces/lib/target-workspaces.ts';
import { currentRepository } from '#src/shared/lib/current-repository.ts';

/**
 * The release plan of the Project whose configuration `--config` names: the configuration is loaded and checked, each
 * target's workspace found (an npm target's manifest must name the repository), the repository's shared `.changeset/`
 * partitioned across its Projects (refusing what makes it ambiguous), and the plan derived from the state observed.
 * The command line has no live GitHub or npm service yet, so it observes nothing and the plan is empty; every failure
 * comes before anything runs.
 */
export const projectPlan = Effect.fn('projectPlan')(function* (configFlag: string) {
  const loaded = yield* loadReleaseConfig(configFlag);
  const repository = yield* currentRepository;

  yield* targetWorkspaces(loaded.file, loaded.config, repository);
  yield* partitionedChangesets(loaded);

  return emptyPlan(loaded.config);
});

/**
 * The Project whose configuration `--config` names, observed through the platform services and planned for the event
 * that started the run: its configuration, the repository root, each target with its workspace, and the plan. Every
 * stage starts here, re-planning its own slice from fresh state.
 */
export const observedProjectPlan = Effect.fn('observedProjectPlan')(function* (configFlag: string, event: ReleaseEvent) {
  const { config, file } = yield* loadReleaseConfig(configFlag);
  const repository = yield* currentRepository;
  const targets = yield* targetWorkspaces(file, config, repository);
  const { root } = yield* repositoryWorkspaces(file);
  const state = yield* observeProject(config, targets);

  return {
    config,
    plan: planReleases(config, state, event),
    root,
    targets,
  };
});
