import { Command } from 'effect/cli';

import { stagePluginCommand } from '#src/app/cli/stage-plugin-command.ts';
import { validatePluginCommand } from '#src/app/cli/validate-plugin-command.ts';

/**
 * The monorepo's plugin validation and staging commands.
 */
export const pluginCommand = Command.make('openai-plugin').pipe(Command.withSubcommands([stagePluginCommand, validatePluginCommand]));
