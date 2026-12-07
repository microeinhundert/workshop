import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { lintFixCommand } from './lint-fix-command.ts';

/**
 * Runs the `lint:fix` command (`scripts/lint-fix-command.ts`) on the process's command line.
 */
lintFixCommand.pipe(
  Command.run({
    version: '0.0.0',
  }),
  Effect.provide(NodeServices.layer),
  NodeRuntime.runMain(),
);
