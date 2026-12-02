import type { RulePlugin } from '@microeinhundert/oxlint-config/rule-plugins';

/**
 * The Studio's rule plugin as every Studio package adds it to the house preset (`withRulePlugins`): the plugin and the
 * rule every Studio package follows, the Studio's select component over a native `h.select`. The Site enables
 * `studio/require-user-scoped-sql` itself, since only it has per-user SQL adapters.
 */
export const STUDIO_RULES: RulePlugin = {
  jsPlugins: ['@microeinhundert/studio-lint-rules/plugin'],
  rules: {
    'studio/prefer-studio-select': 'error',
  },
};
