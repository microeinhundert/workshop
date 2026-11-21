import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { claudeHooksCommand } from '#src/claude-hooks-command.ts';
import { failClosedTeardown } from '#src/fail-closed-teardown.ts';

/**
 * Version the command line reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * The hook a configuration names, run on Node's standard I/O; any outcome but success blocks the tool call.
 */
NodeRuntime.runMain(
  Effect.provide(
    Command.run(claudeHooksCommand, {
      version: VERSION,
    }),
    NodeServices.layer,
  ),
  {
    teardown: failClosedTeardown,
  },
);
