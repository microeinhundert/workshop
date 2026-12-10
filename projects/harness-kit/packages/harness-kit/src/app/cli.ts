#!/usr/bin/env node
import { NodeRuntime } from '@effect/platform-node';
import { exitingTeardown, exitProcess, withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect, Layer, Logger } from 'effect';
import { Digest } from 'effect/crypto';

import { BIN_PLATFORM } from '#src/app/cli/bin-platform.ts';
import { harnessKitProgram } from '#src/app/cli/harness-kit-program.ts';
import { PolicySource } from '#src/features/config/lib/policy-source.ts';
import { CONSOLE_LOGGER } from '#src/features/hook/lib/debug-log.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { failClosedTeardown } from '#src/shared/lib/fail-closed-teardown.ts';
import { withFailureReport } from '#src/shared/lib/failure-report.ts';

/**
 * The hook call or subcommand the arguments name, run on Node's standard I/O; any outcome but success blocks, with its
 * reason on standard error, also where the layer cannot be built (`withLayerFailureReport`). Its logs go through
 * Effect's default logger without debug lines, which only the debug log takes.
 */
harnessKitProgram.pipe(
  withFailureReport,
  Effect.provide(PolicySource.layerNoDeps.pipe(Layer.provideMerge(SessionState.layerNoDeps), Layer.provideMerge(Layer.mergeAll(BIN_PLATFORM, Digest.layerWebCrypto, Logger.layer([CONSOLE_LOGGER]))), withLayerFailureReport)),
  NodeRuntime.runMain({
    disableErrorReporting: true,
    teardown: exitingTeardown(failClosedTeardown, exitProcess),
  }),
);
