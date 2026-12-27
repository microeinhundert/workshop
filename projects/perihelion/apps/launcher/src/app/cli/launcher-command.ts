import { Command } from 'effect/cli';

import { createKeyCommand } from '#src/app/cli/create-key-command.ts';
import { signStageVersionCommand } from '#src/app/cli/sign-stage-version-command.ts';

/**
 * `launcher` with every subcommand.
 */
export const launcherCommand = Command.make('launcher').pipe(Command.withDescription('Prepare what the Launcher downloads the Stage from: the signing key and the signed Version list'), Command.withSubcommands([createKeyCommand, signStageVersionCommand]));
