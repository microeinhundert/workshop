import { Effect } from 'effect';

import { loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import { observeProject } from '#src/features/observe/lib/observe-project.ts';
import { settingsCheck } from '#src/features/settings/lib/settings-check.ts';
import { statusReport } from '#src/features/status/model/status-report.ts';
import { targetWorkspaces } from '#src/features/workspaces/lib/target-workspaces.ts';
import { GitHub } from '#src/shared/api/github.ts';

/**
 * `status`: the Project whose configuration `--config` names, observed through the platform services with reads only (a
 * maintainer's read-only token is enough, and the repository is the GitHub connection's, so the checkout's `origin`
 * names it where `GITHUB_REPOSITORY` is not set), as Markdown: each npm lane's intended and current release and what
 * awaits approval there, what each `files` target released and which files its unfinished versions lack, how each lane
 * is approved, and its GitHub settings checked against what `setup` makes.
 */
export const projectStatus = Effect.fn('projectStatus')(function* (configFlag: string) {
  const { config, file } = yield* loadReleaseConfig(configFlag);
  const gitHub = yield* GitHub;
  const repository = yield* gitHub.repository;
  const targets = yield* targetWorkspaces(file, config, repository);

  // `status` plans nothing, so it reads no changesets: no version of it is held back for them.
  const state = yield* observeProject(config, targets, {
    bumped: [],
    read: 'optional',
  });

  const check = yield* settingsCheck(config);

  return statusReport(
    {
      config,
      configFile: configFlag,
    },
    state,
    check,
  );
});
