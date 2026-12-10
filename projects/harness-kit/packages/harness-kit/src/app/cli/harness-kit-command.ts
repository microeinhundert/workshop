// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Command } from 'effect/cli';

import { configCommand } from '#src/app/cli/config-command.ts';
import { ConfigFlag } from '#src/app/cli/config-flag.ts';
import { explainCommand } from '#src/app/cli/explain-command.ts';
import { gateCommand } from '#src/app/cli/gate-command.ts';
import { gatesCommand } from '#src/app/cli/gates-command.ts';
import { hookCommand } from '#src/app/cli/hook-command.ts';
import { protocolCommand } from '#src/app/cli/protocol-command.ts';
import { settingsCommand } from '#src/app/cli/settings-command.ts';
import { trackerCommand } from '#src/app/cli/tracker-command.ts';

/**
 * The kit's command line, one subcommand per task; a subcommand lives in its own `src/app/cli/<name>-command.ts`.
 */
export const harnessKitCommand = Command.make('harness-kit').pipe(
  Command.withDescription('Agent-harness guardrails for Claude Code; a hook configuration runs `harness-kit hook <event>`'),
  Command.withSubcommands([hookCommand, configCommand, explainCommand, gatesCommand, gateCommand, protocolCommand, settingsCommand, trackerCommand]),
  Command.withGlobalFlags([ConfigFlag]),
);
