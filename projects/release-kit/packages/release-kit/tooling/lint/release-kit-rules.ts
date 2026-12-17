import { architectureRulePlugin } from '@microeinhundert/architecture-lint/plugin';

import { RELEASE_KIT_ARCHITECTURE } from '../architecture.ts';
import { onlyLaneDeploymentWritesStatuses } from './only-lane-deployment-writes-statuses.ts';

/**
 * release-kit's own lint rules, one plugin named `release-kit`: `release-kit/hexagonal-architecture`, the hexagonal
 * layering of `src/` that `tooling/architecture.ts` defines (the rule of `@microeinhundert/architecture-lint`), and
 * `release-kit/only-lane-deployment-writes-statuses`, who writes a Deployment's status: it guards the module
 * `lane-deployment.ts`, so it belongs to the package and not to the house preset. The package enables the second for
 * `src/**` and exempts the one module that writes statuses (`vite.config.ts`).
 */
export const RELEASE_KIT_PLUGIN = architectureRulePlugin('release-kit', RELEASE_KIT_ARCHITECTURE, {
  'only-lane-deployment-writes-statuses': {
    level: 'off',
    note: 'The package enables it for `src/**` and exempts `lane-deployment.ts` (`vite.config.ts`); tests drive the port directly.',
    rule: onlyLaneDeploymentWritesStatuses,
  },
});

/**
 * The rules as the package adds them to the house preset (`withRulePlugins`): the plugin module
 * (`release-kit-plugin.ts`) and the architecture rule as an error.
 */
export const RELEASE_KIT_RULES = RELEASE_KIT_PLUGIN.config('./tooling/lint/release-kit-plugin.ts');
