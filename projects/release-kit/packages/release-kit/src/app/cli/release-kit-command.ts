import { Command } from 'effect/cli';

import { approveCommand } from '#src/app/cli/approve-command.ts';
import { checkCommand } from '#src/app/cli/check-command.ts';
import { deployCommand } from '#src/app/cli/deploy-command.ts';
import { planCommand } from '#src/app/cli/plan-command.ts';
import { rejectCommand } from '#src/app/cli/reject-command.ts';
import { releasePrCommand } from '#src/app/cli/release-pr-command.ts';
import { withWorkflowVersion } from '#src/app/cli/workflow-version.ts';

/**
 * release-kit's command line: one subcommand per stage of the reusable workflow (`plan`, `check` and `release-pr` so
 * far; `verify`, `build`, `publish`, `release`, `deploy`, `teardown`, then `setup` and `status` to come) and the
 * maintainer's `approve`, `reject` and `deploy`; a subcommand lives in its own `src/app/cli/<name>-command.ts`.
 */
export const releaseKitCommand = Command.make('release-kit').pipe(
  Command.withDescription('Release a Project, the targets and lanes of one release.config.ts, from GitHub Actions'),
  Command.withSubcommands([withWorkflowVersion(planCommand), withWorkflowVersion(checkCommand), withWorkflowVersion(releasePrCommand), approveCommand, rejectCommand, deployCommand]),
);
