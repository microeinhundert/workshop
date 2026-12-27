// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { PluginFreshnessOptionsSchema, pluginFreshnessSettings } from '#src/features/plugins/model/plugin-freshness-options.ts';
import { SESSION_START_TIMEOUT, sessionStartTimeout } from '#src/features/session/model/session-start-deadline.ts';

/**
 * The constructor `plugin-freshness` (P3): `{ "use": "plugin-freshness", "id": "plugin-freshness", "options": {
 * "plugins": ["core"] } }` adds a note at each session start for every installed Claude Code plugin it is configured
 * for (all by default) that runs an older version than the newest version folder beside it in the plugin cache (a
 * folder with an orphan marker or a name that is no plain version is ignored) or than the marketplace's checkout, with
 * both versions and the update command. It reads only the local file system, never blocks, and fails open: a missing or
 * unreadable cache gives no note. No change of its options loosens a guardrail, since it guards nothing.
 */
export const PLUGIN_FRESHNESS_CONSTRUCTOR = builtInConstructor({
  decide: ({ pluginFreshnessRule }, options) => {
    return pluginFreshnessRule(options);
  },
  failMode: 'open',
  loosenings: () => {
    return Array.empty<string>();
  },
  matchers: Function.constant({
    events: ['SessionStart'],
  }),
  name: 'plugin-freshness',
  options: PluginFreshnessOptionsSchema,
  rules: () => {
    return import('#src/features/plugins/lib/plugin-freshness-rule.ts');
  },
  timeout: SESSION_START_TIMEOUT,
  timeoutOf: (options) => {
    return sessionStartTimeout(pluginFreshnessSettings(options).deadline);
  },
});
