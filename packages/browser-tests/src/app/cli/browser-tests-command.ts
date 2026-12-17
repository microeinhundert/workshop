import { Command } from 'effect/cli';

import { checkCommand } from '#src/app/cli/check-command.ts';
import { planCommand } from '#src/app/cli/plan-command.ts';
import { reportCommand } from '#src/app/cli/report-command.ts';
import { runCommand } from '#src/app/cli/run-command.ts';

/**
 * `browser-tests`, the command line of this package, with its subcommands.
 */
export const browserTestsCommand = Command.make('browser-tests').pipe(
  Command.withDescription('Check the pages of any URL a browser can open, and test pull requests with cases Claude plans, with Playwright'),
  Command.withSubcommands([checkCommand, planCommand, runCommand, reportCommand]),
);
