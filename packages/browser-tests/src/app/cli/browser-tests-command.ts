import { Command } from 'effect/cli';

import { checkCommand } from '#src/app/cli/check-command.ts';

/**
 * `browser-tests`, the command line of this package, with its subcommands.
 */
export const browserTestsCommand = Command.make('browser-tests').pipe(Command.withDescription('Check the pages of any URL a browser can open, with Playwright'), Command.withSubcommands([checkCommand]));
