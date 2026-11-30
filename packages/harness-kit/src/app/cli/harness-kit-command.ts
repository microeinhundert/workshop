import { Command } from 'effect/cli';

import { ConfigFlag } from '#src/app/cli/config-flag.ts';
import { hookCommand } from '#src/app/cli/hook-command.ts';

/**
 * The kit's command line, one subcommand per task; a subcommand lives in its own `src/app/cli/<name>-command.ts`.
 */
export const harnessKitCommand = Command.make('harness-kit').pipe(
  Command.withDescription('Agent-harness guardrails for Claude Code; a hook configuration runs `harness-kit hook <event>`'),
  Command.withSubcommands([hookCommand]),
  Command.withGlobalFlags([ConfigFlag]),
);
