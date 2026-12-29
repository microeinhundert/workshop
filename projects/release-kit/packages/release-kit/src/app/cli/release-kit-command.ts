// @public-surface: part of release-kit's public surface, so a change here updates its docs in the same change.

import { Command } from 'effect/cli';

import { approveCommand } from '#src/app/cli/approve-command.ts';
import { attachCommand } from '#src/app/cli/attach-command.ts';
import { checkCommand } from '#src/app/cli/check-command.ts';
import { deployCommand } from '#src/app/cli/deploy-command.ts';
import { jobCommand } from '#src/app/cli/job-command.ts';
import { planCommand } from '#src/app/cli/plan-command.ts';
import { rejectCommand } from '#src/app/cli/reject-command.ts';
import { releasePrCommand } from '#src/app/cli/release-pr-command.ts';
import { setupCommand } from '#src/app/cli/setup-command.ts';
import { statusCommand } from '#src/app/cli/status-command.ts';
import { workflowCommand } from '#src/app/cli/workflow-command.ts';
import { withWorkflowFile } from '#src/app/cli/workflow-file.ts';

/**
 * release-kit's command line: `plan`, `check` and `release-pr`, the jobs of the reusable
 * workflow under `job` (`plan`, `build`, `files`, `publish`, `release` and `deploy`;
 * `teardown` to come), the maintainer's `approve`, `reject`, `attach`, `deploy` and `status`,
 * and the admin's `setup`; a subcommand lives in its own `src/app/cli/<name>-command.ts`.
 */
export const releaseKitCommand = Command.make('release-kit').pipe(
  Command.withDescription('Release a Project, the targets and lanes of one release.config.ts, from GitHub Actions'),
  Command.withSubcommands([withWorkflowFile(planCommand), withWorkflowFile(checkCommand), withWorkflowFile(releasePrCommand), jobCommand, approveCommand, rejectCommand, attachCommand, deployCommand, setupCommand, statusCommand, workflowCommand]),
);
