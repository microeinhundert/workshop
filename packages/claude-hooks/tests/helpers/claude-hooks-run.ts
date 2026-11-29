import { Effect, Stdio } from 'effect';
import { Command } from 'effect/cli';

import { claudeHooksCommand } from '#src/app/cli/claude-hooks-command.ts';
import { bashCall, hookStdio, sessionStartInput } from '#tests/helpers/hook-input.ts';

/**
 * The hooks command line, run on the given arguments.
 */
const claudeHooks = Command.runWith(claudeHooksCommand, {
  version: '0.0.0',
});

/**
 * Runs the hooks command line on the given arguments while Claude Code asks about a Bash call of the given command.
 */
export const runClaudeHooks = (args: readonly string[], command: string) => {
  return claudeHooks(args).pipe(Effect.provideService(Stdio.Stdio, hookStdio(bashCall(command))));
};

/**
 * Runs the hooks command line on the given arguments while Claude Code starts a session that works in the given
 * directory.
 */
export const runSessionStartHook = (args: readonly string[], cwd: string) => {
  return claudeHooks(args).pipe(Effect.provideService(Stdio.Stdio, hookStdio(sessionStartInput(cwd))));
};
