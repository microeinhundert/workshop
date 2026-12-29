import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { assembleCommand } from '#src/app/cli/assemble-command.ts';
import { driftCommand } from '#src/app/cli/drift-command.ts';
import { releasedCommand } from '#src/app/cli/released-command.ts';

/**
 * Version the command line reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * The deployment's steps: `released` builds each package's docs from its latest release, `assemble` puts the site
 * together, and `drift` checks the site online against npm.
 */
const docsCommand = Command.make('docs').pipe(Command.withDescription('Build, assemble and check the deployment of the docs'), Command.withSubcommands([releasedCommand, assembleCommand, driftCommand]));

/**
 * Runs the step named on the command line, on Node's file system and processes.
 */
Command.run(docsCommand, {
  version: VERSION,
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
