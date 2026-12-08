import { Effect } from 'effect';

import { checkedTarget } from '#src/features/check/model/feeding-coverage.ts';
import type { LoadedConfig } from '#src/features/config/lib/config-loading.ts';
import { workspaceOf } from '#src/features/workspaces/lib/target-workspaces.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';

/**
 * The targets of a Project's configuration as the feeding-workspace check sees them; a target whose workspace the
 * repository does not have fails, naming it.
 */
export const checkedTargets = (workspaces: readonly Workspace[]) => {
  return (loaded: LoadedConfig) => {
    const toChecked = checkedTarget(loaded.config.name, workspaces);

    return Effect.forEach(
      loaded.config.targets,
      (target) => {
        return Effect.as(workspaceOf(workspaces, target), toChecked(target));
      },
      {
        concurrency: 1,
      },
    );
  };
};
