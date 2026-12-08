import { Effect } from 'effect';

import type { CheckedTarget } from '#src/features/check/model/feeding-coverage.ts';
import type { LoadedConfig } from '#src/features/config/lib/config-loading.ts';
import { workspaceOf } from '#src/features/workspaces/lib/target-workspaces.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import { feedingWorkspaces } from '#src/features/workspaces/model/workspace-graph.ts';

/**
 * The targets of a Project's configuration as the feeding-workspace check sees them; a target whose workspace the
 * repository does not have fails, naming it.
 */
export const checkedTargets = (workspaces: readonly Workspace[]) => {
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
