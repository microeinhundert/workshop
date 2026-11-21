import { Command } from 'effect/cli';

import { codeGraphSessionStartCommand } from '#src/commands/codegraph-session-start-command.ts';
import { verifierBashGuardCommand } from '#src/commands/verifier-bash-guard-command.ts';

/**
 * The repository's Claude Code hooks as one command line, one subcommand per hook.
 */
export const claudeHooksCommand = Command.make('claude-hooks').pipe(
  Command.withDescription("The repository's Claude Code hooks; a hook's configuration names its subcommand"),
  Command.withSubcommands([codeGraphSessionStartCommand, verifierBashGuardCommand]),
);
