#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { pluginCommand } from '#src/app/cli/plugin-command.ts';

/**
 * The command version; this private workspace package has no release version.
 */
const VERSION = '0.0.0';

/**
 * Runs plugin validation on Node's platform services with Effect's CLI diagnostics and exit codes.
 */
Command.run(pluginCommand, {
  version: VERSION,
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
