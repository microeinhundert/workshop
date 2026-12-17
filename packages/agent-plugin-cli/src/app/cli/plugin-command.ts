import { Command } from 'effect/cli';

import { stagePluginCommand } from '#src/app/cli/stage-plugin-command.ts';
import { validatePluginCommand } from '#src/app/cli/validate-plugin-command.ts';

/**
 * The validation and staging commands for agent plugins.
 */
export const pluginCommand = Command.make('agent-plugin').pipe(Command.withDescription('Validate and stage agent plugins for ChatGPT (and Codex) and Claude Code'), Command.withSubcommands([stagePluginCommand, validatePluginCommand]));
