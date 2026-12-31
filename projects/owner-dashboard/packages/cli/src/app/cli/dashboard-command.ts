import { Command } from 'effect/cli';

import { compareCommand } from '#src/app/cli/compare-command.ts';
import { decideCommand } from '#src/app/cli/decide-command.ts';
import { prepareCommand } from '#src/app/cli/prepare-command.ts';
import { writeCommand } from '#src/app/cli/write-command.ts';

/**
 * `dashboard` with every subcommand.
 */
export const dashboardCommand = Command.make('dashboard').pipe(
  Command.withDescription('Keep the Dashboard up to date, and prepare what a Claude session uploads as its page'),
  Command.withSubcommands([compareCommand, decideCommand, prepareCommand, writeCommand]),
);
