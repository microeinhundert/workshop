import { STUDIO_PLUGIN } from './studio-plugin.ts';

/**
 * The Studio's rule plugin as every Studio package adds it to the house preset (`withRulePlugins`): the plugin and the
 * rule every Studio package follows, the Studio's select component over a native `h.select`. The Site enables the rules
 * the table leaves off (`studio/require-user-scoped-sql` and the others) itself, since only it has per-user SQL
 * adapters.
 */
export const STUDIO_RULES = STUDIO_PLUGIN.config('@microeinhundert/studio-lint-rules/plugin');
