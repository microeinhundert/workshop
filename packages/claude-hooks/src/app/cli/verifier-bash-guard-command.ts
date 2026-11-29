import { Command } from 'effect/cli';

import { guardVerifierCommand } from '#src/features/verifier/lib/verifier-command-guard.ts';

/**
 * `verifier-bash-guard`: the `PreToolUse` hook of the verifier subagent's Bash calls, which lets its checks and
 * read-only git commands run and blocks every other command.
 */
export const verifierBashGuardCommand = Command.make('verifier-bash-guard', {}, () => {
  return guardVerifierCommand;
}).pipe(Command.withDescription("Guard the verifier subagent's Bash calls: allow its checks and read-only git, block everything else"));
