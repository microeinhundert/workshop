import { architectureRulePlugin } from '@microeinhundert/architecture-lint/plugin';

import { UI_ARCHITECTURE } from '../architecture.ts';

/**
 * The UI kit's own lint rule, `ui/hexagonal-architecture`: the dependencies of `src/` that `tooling/architecture.ts`
 * allows, enforced by the rule of `@microeinhundert/architecture-lint`.
 */
export const UI_PLUGIN = architectureRulePlugin('ui', UI_ARCHITECTURE);

/**
 * The rule as the UI kit adds it to the house preset (`withRulePlugins`): the plugin module (`ui-plugin.ts`) and the
 * rule as an error.
 */
export const UI_RULES = UI_PLUGIN.config('./tooling/lint/ui-plugin.ts');
