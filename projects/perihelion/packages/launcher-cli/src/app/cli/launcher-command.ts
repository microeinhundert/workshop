import { createKeyCommand } from '@microeinhundert/updates/signing';
import { Command } from 'effect/cli';

import { fetchVoiceCommand } from '#src/app/cli/fetch-voice-command.ts';
import { packageCommand } from '#src/app/cli/package-command.ts';
import { removeLauncherVersionCommand } from '#src/app/cli/remove-launcher-version-command.ts';
import { removeStageVersionCommand } from '#src/app/cli/remove-stage-version-command.ts';
import { signLauncherVersionCommand } from '#src/app/cli/sign-launcher-version-command.ts';
import { signStageVersionCommand } from '#src/app/cli/sign-stage-version-command.ts';

/**
 * `create-key`, in the words of who builds a Launcher.
 */
const launcherKeyCommand = createKeyCommand.pipe(Command.withDescription('Create the Ed25519 key pair that Version lists are signed with, and print the public key a Launcher is built with. The private key is never printed'));

/**
 * `launcher` with every subcommand.
 */
export const launcherCommand = Command.make('launcher').pipe(
  Command.withDescription('Fetch the voice the Launcher speaks with, package the Launcher as an app, and prepare what it downloads the Stage and its own newer Versions from: the signing keys and the two signed Version lists'),
  Command.withSubcommands([launcherKeyCommand, fetchVoiceCommand, packageCommand, signStageVersionCommand, removeStageVersionCommand, signLauncherVersionCommand, removeLauncherVersionCommand]),
);
