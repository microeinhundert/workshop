import { Command } from 'effect/cli';

import { buildCommand } from '#src/app/cli/build-command.ts';
import { captureCommand } from '#src/app/cli/capture-command.ts';
import { editorCommand } from '#src/app/cli/editor-command.ts';
import { formatCommand } from '#src/app/cli/format-command.ts';
import { gameCommand } from '#src/app/cli/game-command.ts';
import { generateCommand } from '#src/app/cli/generate-command.ts';
import { mcpCommand } from '#src/app/cli/mcp-command.ts';
import { testCommand } from '#src/app/cli/test-command.ts';

/**
 * `stage`, the command line of this workspace, with a subcommand per engine task and the C++ formatter.
 */
export const stageCommand = Command.make('stage').pipe(
  Command.withDescription('Build, generate, test, open, run and capture the Perihelion stage with Unreal Engine 5.9, and lay out its C++'),
  Command.withSubcommands([buildCommand, generateCommand, testCommand, editorCommand, mcpCommand, gameCommand, captureCommand, formatCommand]),
);
