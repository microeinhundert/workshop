import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { lintRuleCommand } from './lint-rule-command.ts';

/**
 * Runs the `lint:rule` command (`scripts/lint-rule-command.ts`) on the process's command line.
 */
lintRuleCommand.pipe(
  Command.run({
    version: '0.0.0',
  }),
  Effect.provide(NodeServices.layer),
  NodeRuntime.runMain(),
);
