#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { houseRulesCommand } from './cli/house-rules-command.ts';

/**
 * `house-rules <command>`, on Node's own type stripping with no build step. The other
 * command of the package, `house-lint`, hands every argument to Oxlint and so has no tree.
 */
Command.run(houseRulesCommand, {
  version: '0.0.0',
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
