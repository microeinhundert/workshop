// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { Command } from 'effect/cli';

import { baselineCommand } from '#src/app/cli/baseline-command.ts';
import { checkCommand } from '#src/app/cli/check-command.ts';
import { ConfigFlag } from '#src/app/cli/command-flags.ts';
import { configCommand } from '#src/app/cli/config-command.ts';
import { explainCommand } from '#src/app/cli/explain-command.ts';

/**
 * The command line, one subcommand per task; a subcommand lives in its own `src/app/cli/<name>-command.ts`.
 */
export const workspaceChecksCommand = Command.make('workspace-checks').pipe(
  Command.withDescription("The repository-wide structure checks a workspace-checks.config.ts configures, compared with the repository's baseline of known Violations"),
  Command.withSubcommands([checkCommand, baselineCommand, configCommand, explainCommand]),
  Command.withGlobalFlags([ConfigFlag]),
);
