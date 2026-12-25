// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { ConfigFlag } from '#src/app/cli/config-flag.ts';
import { RootFlag, type ScopeFlags } from '#src/app/cli/root-flag.ts';
import { settingsScope } from '#src/features/settings/lib/settings-place.ts';
import { checkSettings, syncSettings } from '#src/features/settings/lib/settings-sync.ts';

/**
 * `--plugin <folder>`: the plugin whose `hooks/hooks.json` to use instead of the project's `.claude/settings.json`.
 */
const pluginFlag = Flag.Directory('plugin', {
  mustExist: true,
}).pipe(Flag.optional, Flag.withDescription("The plugin folder whose hooks/hooks.json to use instead of the project's .claude/settings.json"));

/**
 * Syncs the settings file of the scope the flags name with the configuration `--config` names.
 */
const syncScopeSettings = Effect.fn('syncScopeSettings')(function* ({ plugin, root }: ScopeFlags) {
  const configFlag = yield* ConfigFlag;
  const scope = yield* settingsScope(plugin, root);

  return yield* syncSettings(scope, configFlag);
});

/**
 * Checks the settings file of the scope the flags name against the configuration `--config` names.
 */
const checkScopeSettings = Effect.fn('checkScopeSettings')(function* ({ plugin, root }: ScopeFlags) {
  const configFlag = yield* ConfigFlag;
  const scope = yield* settingsScope(plugin, root);

  return yield* checkSettings(scope, configFlag);
});

/**
 * `settings sync`: writes the hook entries, permission rules, sandbox and rules the configuration needs.
 */
const syncCommand = Command.make(
  'sync',
  {
    plugin: pluginFlag,
    root: RootFlag,
  },
  syncScopeSettings,
).pipe(
  Command.withDescription(
    "Write a hook entry for each event with an active Policy, the configuration's permission rules and sandbox, and the rules it copies into .claude/settings.json and .claude/rules/ (a plugin's hooks/hooks.json gets its hook entries only), keeping every other entry",
  ),
);

/**
 * `settings check`: fails when the settings file or the rules do not hold what the configuration writes.
 */
const checkCommand = Command.make(
  'check',
  {
    plugin: pluginFlag,
    root: RootFlag,
  },
  checkScopeSettings,
).pipe(Command.withDescription("Fail when .claude/settings.json, the rules of .claude/rules/ or a plugin's hooks/hooks.json do not hold what settings sync would write"));

/**
 * `settings`: the parts of Claude Code's settings the kit writes from its configuration.
 */
export const settingsCommand = Command.make('settings').pipe(Command.withDescription("The hook entries, permission rules, sandbox and rules of Claude Code's settings, written from the configuration"), Command.withSubcommands([syncCommand, checkCommand]));
