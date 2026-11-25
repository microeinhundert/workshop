import { Command } from 'effect/cli';

import { validatePluginCommand } from '#src/commands/validate-plugin-command.ts';
import { validateSkillCommand } from '#src/commands/validate-skill-command.ts';

/**
 * The monorepo's plugin and standalone skill validation commands.
 */
export const pluginCommand = Command.make('studio-plugin').pipe(Command.withSubcommands([validatePluginCommand, validateSkillCommand]));
