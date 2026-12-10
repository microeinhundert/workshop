import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { newRuleCommand } from './new-rule-command.ts';

/**
 * Runs the `new-rule` command (`scripts/new-rule-command.ts`) on the process's command line.
 */
newRuleCommand.pipe(
  Command.run({
    version: '0.0.0',
  }),
  Effect.provide(NodeServices.layer),
  NodeRuntime.runMain(),
);
