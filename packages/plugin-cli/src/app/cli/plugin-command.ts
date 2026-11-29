import { Command } from 'effect/cli';

import { validatePluginCommand } from '#src/app/cli/validate-plugin-command.ts';
import { validateSkillCommand } from '#src/app/cli/validate-skill-command.ts';

/**
 * The monorepo's plugin and standalone skill validation commands.
 */
export const pluginCommand = Command.make('studio-plugin').pipe(Command.withSubcommands([validatePluginCommand, validateSkillCommand]));
