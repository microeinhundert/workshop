import { Command } from 'effect/cli';

import { mergeGateCommand } from '#src/app/cli/merge-gate-command.ts';
import { ownerApprovalCommand } from '#src/app/cli/owner-approval-command.ts';

/**
 * agent-kit's command line: `owner-approval` and `merge-gate`.
 */
export const agentKitCommand = Command.make('agent-kit').pipe(Command.withDescription("The agent's own deterministic commands"), Command.withSubcommands([ownerApprovalCommand, mergeGateCommand]));
