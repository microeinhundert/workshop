#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { harnessKitCommand } from '#src/app/cli/harness-kit-command.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';
import { failClosedTeardown } from '#src/shared/lib/fail-closed-teardown.ts';
import { withFailureReport } from '#src/shared/lib/failure-report.ts';

/**
 * Version the command line reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * The Policies every hook call runs: none, until the command line loads them from a configuration.
 */
const POLICIES = HookPolicies.of({
  policies: [],
});

/**
 * The subcommand the arguments name, run on Node's standard I/O; any outcome but success blocks, with its reason on
 * standard error.
 */
Command.run(harnessKitCommand, {
  version: VERSION,
}).pipe(
  Effect.provideService(HookPolicies, POLICIES),
  withFailureReport,
  Effect.provide(NodeServices.layer),
  NodeRuntime.runMain({
    disableErrorReporting: true,
    teardown: failClosedTeardown,
  }),
);
