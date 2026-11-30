#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { harnessKitCommand } from '#src/app/cli/harness-kit-command.ts';
import { failClosedTeardown } from '#src/shared/lib/fail-closed-teardown.ts';

/**
 * Version the command line reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * The subcommand the arguments name, run on Node's standard I/O; any outcome but success blocks.
 */
Command.run(harnessKitCommand, {
  version: VERSION,
}).pipe(
  Effect.provide(NodeServices.layer),
  NodeRuntime.runMain({
    teardown: failClosedTeardown,
  }),
);
