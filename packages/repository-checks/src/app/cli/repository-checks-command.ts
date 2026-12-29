import { Command } from 'effect/cli';

import { commitSubjectCommand } from '#src/app/cli/commit-subject-command.ts';
import { failedCheckCommand } from '#src/app/cli/failed-check-command.ts';
import { mergedBranchesCommand } from '#src/app/cli/merged-branches-command.ts';
import { publicSurfaceCommand } from '#src/app/cli/public-surface-command.ts';
import { screenshotsCommand } from '#src/app/cli/screenshots-command.ts';
import { staleIssuesCommand } from '#src/app/cli/stale-issues-command.ts';
import { webLinksCommand } from '#src/app/cli/web-links-command.ts';

/**
 * The command line of the package, one subcommand per task; a
 * subcommand lives in its own `src/app/cli/<name>-command.ts`.
 */
export const repositoryChecksCommand = Command.make('repository-checks').pipe(
  Command.withDescription('What only this repository checks, beside its Checks, which `workspace-checks` runs'),
  Command.withSubcommands([commitSubjectCommand, failedCheckCommand, mergedBranchesCommand, publicSurfaceCommand, screenshotsCommand, staleIssuesCommand, webLinksCommand]),
);
