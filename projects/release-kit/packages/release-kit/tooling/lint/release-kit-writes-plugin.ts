import { rulePlugin } from '@microeinhundert/oxlint-config/rule-kit';

import { onlyLaneDeploymentWritesStatuses } from './only-lane-deployment-writes-statuses.ts';

/**
 * release-kit's rule on who writes a Deployment's status, `release-kit-writes/only-lane-deployment-writes-statuses`:
 * it guards the module `lane-deployment.ts`, so it belongs to the package and not to the house preset. It sits in a
 * plugin of its own, since the architecture rule's plugin is `release-kit`. The package enables it for `src/**` and
 * exempts the one module that writes statuses (`vite.config.ts`).
 */
export const RELEASE_KIT_WRITES_PLUGIN = rulePlugin('release-kit-writes', {
  'only-lane-deployment-writes-statuses': {
    level: 'off',
    note: 'The package enables it for `src/**` and exempts `lane-deployment.ts` (`vite.config.ts`); tests drive the port directly.',
    rule: onlyLaneDeploymentWritesStatuses,
  },
});

export default RELEASE_KIT_WRITES_PLUGIN.plugin;
