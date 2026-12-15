import { Command } from 'effect/cli';

import { stagePluginCommand } from '#src/app/cli/stage-plugin-command.ts';
import { validatePluginCommand } from '#src/app/cli/validate-plugin-command.ts';

/**
 * The validation and staging commands for OpenAI plugins.
 */
export const pluginCommand = Command.make('openai-plugin').pipe(Command.withDescription('Validate and stage OpenAI plugins for ChatGPT and Codex'), Command.withSubcommands([stagePluginCommand, validatePluginCommand]));
