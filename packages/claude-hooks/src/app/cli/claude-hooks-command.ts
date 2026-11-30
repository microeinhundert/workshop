import { Command } from 'effect/cli';

import { codeGraphSessionStartCommand } from '#src/app/cli/codegraph-session-start-command.ts';
import { verifierBashGuardCommand } from '#src/app/cli/verifier-bash-guard-command.ts';
import { workspaceSessionStartCommand } from '#src/app/cli/workspace-session-start-command.ts';
import { worktreeSessionStartCommand } from '#src/app/cli/worktree-session-start-command.ts';

/**
 * The repository's Claude Code hooks as one command line, one subcommand per hook.
 */
export const claudeHooksCommand = Command.make('claude-hooks').pipe(
  Command.withDescription("The repository's Claude Code hooks; a hook's configuration names its subcommand"),
  Command.withSubcommands([codeGraphSessionStartCommand, verifierBashGuardCommand, workspaceSessionStartCommand, worktreeSessionStartCommand]),
);
