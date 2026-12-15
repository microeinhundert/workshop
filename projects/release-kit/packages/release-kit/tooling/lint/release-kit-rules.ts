import { architectureRulePlugin } from '@microeinhundert/architecture-lint/plugin';

import { RELEASE_KIT_ARCHITECTURE } from '../architecture.ts';

/**
 * release-kit's own lint rule, `release-kit/hexagonal-architecture`: the hexagonal layering of `src/` that
 * `tooling/architecture.ts` defines, enforced by the rule of `@microeinhundert/architecture-lint`.
 */
export const RELEASE_KIT_PLUGIN = architectureRulePlugin('release-kit', RELEASE_KIT_ARCHITECTURE);

/**
 * The rule as the package adds it to the house preset (`withRulePlugins`): the plugin module (`release-kit-plugin.ts`)
 * and the rule as an error.
 */
export const RELEASE_KIT_RULES = RELEASE_KIT_PLUGIN.config('./tooling/lint/release-kit-plugin.ts');
