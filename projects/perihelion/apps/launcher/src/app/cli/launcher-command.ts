import { createKeyCommand } from '@microeinhundert/updates/signing';
import { Command } from 'effect/cli';

import { removeStageVersionCommand } from '#src/app/cli/remove-stage-version-command.ts';
import { signStageVersionCommand } from '#src/app/cli/sign-stage-version-command.ts';

/**
 * `create-key`, in the words of who builds a Launcher.
 */
const launcherKeyCommand = createKeyCommand.pipe(Command.withDescription('Create the Ed25519 key pair that Version lists are signed with, and print the public key a Launcher is built with. The private key is never printed'));

/**
 * `launcher` with every subcommand.
 */
export const launcherCommand = Command.make('launcher').pipe(
  Command.withDescription('Prepare what the Launcher downloads the Stage from: the signing keys and the signed Version list'),
  Command.withSubcommands([launcherKeyCommand, signStageVersionCommand, removeStageVersionCommand]),
);
