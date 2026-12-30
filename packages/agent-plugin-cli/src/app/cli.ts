#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { agentPluginCommand } from '#src/app/cli/agent-plugin-command.ts';

/**
 * Runs plugin validation on Node's platform services with Effect's CLI diagnostics and exit codes.
 */
Command.run(agentPluginCommand, {
  version: '0.0.0',
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
