import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { claudeHooksCommand } from '#src/app/cli/claude-hooks-command.ts';
import { failClosedTeardown } from '#src/shared/lib/fail-closed-teardown.ts';

/**
 * Version the command line reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * The hook a configuration names, run on Node's standard I/O; any outcome but success blocks the tool call.
 */
Command.run(claudeHooksCommand, {
  version: VERSION,
}).pipe(
  Effect.provide(NodeServices.layer),
  NodeRuntime.runMain({
    teardown: failClosedTeardown,
  }),
);
