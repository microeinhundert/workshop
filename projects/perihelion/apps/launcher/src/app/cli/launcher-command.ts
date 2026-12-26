import { Command } from 'effect/cli';

import { createKeyCommand } from '#src/app/cli/create-key-command.ts';
import { signReleaseCommand } from '#src/app/cli/sign-release-command.ts';

/**
 * `launcher` with every subcommand.
 */
export const launcherCommand = Command.make('launcher').pipe(Command.withDescription('Prepare what the Launcher downloads the Stage from: the signing key and the signed list of versions'), Command.withSubcommands([createKeyCommand, signReleaseCommand]));
