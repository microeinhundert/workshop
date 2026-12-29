#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { assembleCommand } from '#src/app/cli/assemble-command.ts';
import { buildIfStaleCommand } from '#src/app/cli/build-if-stale-command.ts';
import { driftCommand } from '#src/app/cli/drift-command.ts';
import { releasedCommand } from '#src/app/cli/released-command.ts';
import { stampCommand } from '#src/app/cli/stamp-command.ts';

/**
 * Version the command line reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * `build-if-stale` builds a project's pages before its tests. The deployment's steps: `released`
 * builds each package's docs from its latest release, `assemble` puts the site together, `drift`
 * checks the site online against npm, and `stamp` writes a new release's version into its docs.
 */
const docsCommand = Command.make('docs').pipe(Command.withDescription('Build, assemble and check the docs'), Command.withSubcommands([releasedCommand, assembleCommand, driftCommand, stampCommand, buildIfStaleCommand]));

/**
 * Runs the step named on the command line, on Node's file system and processes.
 */
Command.run(docsCommand, {
  version: VERSION,
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
