import { Command } from 'effect/cli';

import { planCommand } from '#src/app/cli/plan-command.ts';

/**
 * release-kit's command line, one subcommand per stage of the reusable workflow (`plan` so far; `release-pr`, `verify`,
 * `build`, `publish`, `release`, `deploy`, `teardown`, then `check`, `setup`, `status`, `approve` and `reject` to come);
 * a subcommand lives in its own `src/app/cli/<name>-command.ts`.
 */
export const releaseKitCommand = Command.make('release-kit').pipe(Command.withDescription('Release a Project, the targets and lanes of one release.config.ts, from GitHub Actions'), Command.withSubcommands([planCommand]));
