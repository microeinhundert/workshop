import { Command } from 'effect/cli';

import { checkCommand } from '#src/app/cli/check-command.ts';
import { planCommand } from '#src/app/cli/plan-command.ts';

/**
 * release-kit's command line, one subcommand per stage of the reusable workflow (`plan` and `check` so far; `release-pr`
 * is built in `release-pr-command.ts` and joins once Git and GitHub have live layers; `verify`, `build`, `publish`,
 * `release`, `deploy`, `teardown`, then `setup`, `status`, `approve` and `reject` to come);
 * a subcommand lives in its own `src/app/cli/<name>-command.ts`.
 */
export const releaseKitCommand = Command.make('release-kit').pipe(Command.withDescription('Release a Project, the targets and lanes of one release.config.ts, from GitHub Actions'), Command.withSubcommands([planCommand, checkCommand]));
