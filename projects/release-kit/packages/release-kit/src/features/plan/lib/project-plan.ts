import { Effect } from 'effect';

import { loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import { EMPTY_OBSERVED_STATE } from '#src/features/observe/model/observed-state.ts';
import { planReleases } from '#src/features/plan/model/release-plan.ts';
import { targetWorkspaces } from '#src/features/workspaces/lib/target-workspaces.ts';
import { currentRepository } from '#src/shared/lib/current-repository.ts';

/**
 * The release plan of the Project whose configuration `--config` names: the configuration is loaded and checked, each
 * target's workspace found (an npm target's manifest must name the repository), and the plan derived from the state
 * observed. Nothing is observed yet, so the plan is empty; every failure comes before anything runs.
 */
export const projectPlan = Effect.fn('projectPlan')(function* (configFlag: string) {
  const { config, file } = yield* loadReleaseConfig(configFlag);
  const repository = yield* currentRepository;

  yield* targetWorkspaces(file, config, repository);

  return planReleases(config, EMPTY_OBSERVED_STATE);
});
