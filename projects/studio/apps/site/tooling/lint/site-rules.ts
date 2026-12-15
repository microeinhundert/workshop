import { architectureRulePlugin } from '@microeinhundert/architecture-lint/plugin';

import { SITE_ARCHITECTURE } from '../architecture.ts';

/**
 * The Site's own lint rule, `site/hexagonal-architecture`: the hexagonal layering of `src/` that
 * `tooling/architecture.ts` defines, enforced by the rule of `@microeinhundert/architecture-lint`.
 */
export const SITE_PLUGIN = architectureRulePlugin('site', SITE_ARCHITECTURE);

/**
 * The rule as the Site adds it to the house preset (`withRulePlugins`): the plugin module (`site-plugin.ts`) and the
 * rule as an error.
 */
export const SITE_RULES = SITE_PLUGIN.config('./tooling/lint/site-plugin.ts');
