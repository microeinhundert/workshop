import { Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { ConfigFlag } from '#src/app/cli/config-flag.ts';
import { checkSettings, type SettingsScope, syncSettings } from '#src/features/settings/lib/settings-sync.ts';

/**
 * `--plugin <folder>`: the plugin whose `hooks/hooks.json` to use instead of the project's `.claude/settings.json`.
 */
const pluginFlag = Flag.Directory('plugin', {
  mustExist: true,
}).pipe(Flag.optional, Flag.withDescription("The plugin folder whose hooks/hooks.json to use instead of the project's .claude/settings.json"));

/**
 * Syncs the scope's settings file with the configuration `--config` names.
 */
const syncScopeSettings = Effect.fn('syncScopeSettings')(function* (scope: SettingsScope) {
  const configFlag = yield* ConfigFlag;

  return yield* syncSettings(scope, configFlag);
});

/**
 * Checks the scope's settings file against the configuration `--config` names.
 */
const checkScopeSettings = Effect.fn('checkScopeSettings')(function* (scope: SettingsScope) {
  const configFlag = yield* ConfigFlag;

  return yield* checkSettings(scope, configFlag);
});

/**
 * `settings sync`: writes the hook entries the configuration needs.
 */
const syncCommand = Command.make(
  'sync',
  {
    plugin: pluginFlag,
  },
  ({ plugin }) => {
    return syncScopeSettings(plugin);
  },
).pipe(Command.withDescription("Write a hook entry for each event with an active Policy into .claude/settings.json or a plugin's hooks/hooks.json, keeping every other entry"));

/**
 * `settings check`: fails when the settings file does not hold the hook entries the configuration needs.
 */
const checkCommand = Command.make(
  'check',
  {
    plugin: pluginFlag,
  },
  ({ plugin }) => {
    return checkScopeSettings(plugin);
  },
).pipe(Command.withDescription("Fail when .claude/settings.json or a plugin's hooks/hooks.json does not hold the hook entries the configuration needs"));

/**
 * `settings`: the hook entries of Claude Code's settings that run the kit.
 */
export const settingsCommand = Command.make('settings').pipe(Command.withDescription("The hook entries of Claude Code's settings that run harness-kit, written from the configuration"), Command.withSubcommands([syncCommand, checkCommand]));
