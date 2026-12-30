import { Command } from 'effect/cli';

import { stageCommand } from '#src/app/cli/stage-command.ts';
import { validateCommand } from '#src/app/cli/validate-command.ts';

/**
 * The validation and staging commands for agent plugins.
 */
export const agentPluginCommand = Command.make('agent-plugin').pipe(Command.withDescription('Validate and stage agent plugins for ChatGPT (and Codex) and Claude Code'), Command.withSubcommands([stageCommand, validateCommand]));
