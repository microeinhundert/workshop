import { Command } from 'effect/cli';

import { buildCommand } from '#src/app/cli/build-command.ts';
import { captureCommand } from '#src/app/cli/capture-command.ts';
import { compareCommand } from '#src/app/cli/compare-command.ts';
import { editorCommand } from '#src/app/cli/editor-command.ts';
import { formatCommand } from '#src/app/cli/format-command.ts';
import { gameCommand } from '#src/app/cli/game-command.ts';
import { generateCommand } from '#src/app/cli/generate-command.ts';
import { lintCommand } from '#src/app/cli/lint-command.ts';
import { mcpCommand } from '#src/app/cli/mcp-command.ts';
import { profileCommand } from '#src/app/cli/profile-command.ts';
import { referenceCommand } from '#src/app/cli/reference-command.ts';
import { remoteCommand } from '#src/app/cli/remote-command.ts';
import { testCommand } from '#src/app/cli/test-command.ts';

/**
 * `stage`, the command line of this workspace, with a subcommand per engine task, the C++ formatter and the C++ lint.
 */
export const stageCommand = Command.make('stage').pipe(
  Command.withDescription('Build, generate, test, open, run, capture and drive the Perihelion stage with Unreal Engine 5.9, capture the original to compare it with, and lay out and lint its C++'),
  Command.withSubcommands([buildCommand, generateCommand, testCommand, editorCommand, mcpCommand, gameCommand, captureCommand, remoteCommand, referenceCommand, compareCommand, profileCommand, formatCommand, lintCommand]),
);
