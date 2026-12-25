// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { ConfigFlag } from '#src/app/cli/config-flag.ts';
import { RootFlag, type ScopeFlags } from '#src/app/cli/root-flag.ts';
import { checkConfig } from '#src/features/check/lib/config-check.ts';
import { settingsScope } from '#src/features/settings/lib/settings-place.ts';

/**
 * Checks the configuration `--config` names, or the one of the scope the flags name.
 */
const checkScopeConfig = Effect.fn('checkScopeConfig')(function* ({ plugin, root }: ScopeFlags) {
  const configFlag = yield* ConfigFlag;
  const scope = yield* settingsScope(plugin, root);

  return yield* checkConfig(scope, configFlag);
});

/**
 * `config check`: whether the configuration can be used as it is.
 */
const checkCommand = Command.make(
  'check',
  {
    plugin: Flag.Directory('plugin', {
      mustExist: true,
    }).pipe(Flag.optional, Flag.withDescription("The plugin folder whose configuration and hooks/hooks.json to check instead of the project's")),
    root: RootFlag,
  },
  checkScopeConfig,
).pipe(
  Command.withDescription(
    'Decode the harness configuration, ask each adapter for its capabilities and check the hook entries of the settings, naming every problem and its fix; a file --config names is checked as if it lay in place of the configuration the hooks run',
  ),
);

/**
 * `config`: the harness configuration.
 */
export const configCommand = Command.make('config').pipe(Command.withDescription('The harness configuration'), Command.withSubcommands([checkCommand]));
