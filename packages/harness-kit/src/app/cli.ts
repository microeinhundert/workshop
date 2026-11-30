#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, Layer, Logger } from 'effect';
import { Command } from 'effect/cli';
import { Digest } from 'effect/crypto';

import { harnessKitCommand } from '#src/app/cli/harness-kit-command.ts';
import { exitProcess } from '#src/app/process-exit.ts';
import { PolicySource } from '#src/features/config/lib/policy-source.ts';
import { CONSOLE_LOGGER } from '#src/features/hook/lib/debug-log.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { TrackerSource } from '#src/features/tracker/lib/tracker-source.ts';
import { exitingTeardown } from '#src/shared/lib/exiting-teardown.ts';
import { failClosedTeardown } from '#src/shared/lib/fail-closed-teardown.ts';
import { withFailureReport } from '#src/shared/lib/failure-report.ts';

/**
 * Version the command line reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * The subcommand the arguments name, run on Node's standard I/O; any outcome but success blocks, with its reason on
 * standard error. Its logs go through Effect's default logger without debug lines, which only the debug log takes.
 */
Command.run(harnessKitCommand, {
  version: VERSION,
}).pipe(
  withFailureReport,
  Effect.provide(Layer.merge(PolicySource.layerNoDeps, TrackerSource.layerNoDeps).pipe(Layer.provideMerge(SessionState.layerNoDeps), Layer.provideMerge(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto, Logger.layer([CONSOLE_LOGGER]))))),
  NodeRuntime.runMain({
    disableErrorReporting: true,
    teardown: exitingTeardown(failClosedTeardown, exitProcess),
  }),
);
