import { Command } from 'effect/cli';

import { prepareCommand } from '#src/app/cli/prepare-command.ts';

/**
 * `dashboard` with every subcommand.
 */
export const dashboardCommand = Command.make('dashboard').pipe(Command.withDescription('Prepare what a Claude session uploads as the Dashboard'), Command.withSubcommands([prepareCommand]));
