import { Effect } from 'effect';

import { loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import { observeProject } from '#src/features/observe/lib/observe-project.ts';
import { settingsCheck } from '#src/features/settings/lib/settings-check.ts';
import { statusReport } from '#src/features/status/model/status-report.ts';
import { targetWorkspaces } from '#src/features/workspaces/lib/target-workspaces.ts';
import { currentRepository } from '#src/shared/api/current-repository.ts';

/**
 * `status`: the Project whose configuration `--config` names, observed through the platform services with reads only
 * (a maintainer's read-only token is enough), as Markdown: each npm lane's intended and current release and what
 * awaits approval there, how each lane is approved, and its GitHub settings checked against what `setup` makes.
 */
export const projectStatus = Effect.fn('projectStatus')(function* (configFlag: string) {
  const { config, file } = yield* loadReleaseConfig(configFlag);
  const repository = yield* currentRepository;
  const targets = yield* targetWorkspaces(file, config, repository);
  const state = yield* observeProject(config, targets);
  const check = yield* settingsCheck(config);

  return statusReport(config, state, check);
});
