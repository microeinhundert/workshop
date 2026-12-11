import { Command } from 'effect/cli';

import { claimCommand } from '#src/app/cli/claim-command.ts';
import { failCommand } from '#src/app/cli/fail-command.ts';
import { mergeGateCommand } from '#src/app/cli/merge-gate-command.ts';
import { ownerApprovalCommand } from '#src/app/cli/owner-approval-command.ts';
import { queueCommand } from '#src/app/cli/queue-command.ts';
import { releaseCommand } from '#src/app/cli/release-command.ts';
import { stateCommand } from '#src/app/cli/state-command.ts';

/**
 * agent-kit's command line: `owner-approval` and `merge-gate`, and the commands of the claim protocol: `claim`,
 * `release`, `state`, `fail` and `queue`.
 */
export const agentKitCommand = Command.make('agent-kit').pipe(
  Command.withDescription("The agent's own deterministic commands"),
  Command.withSubcommands([ownerApprovalCommand, mergeGateCommand, claimCommand, releaseCommand, stateCommand, failCommand, queueCommand]),
);
