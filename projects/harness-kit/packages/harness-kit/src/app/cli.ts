#!/usr/bin/env node
import { NodeRuntime } from '@effect/platform-node';
import { failClosedTeardown } from '@microeinhundert/effect-kit';
import { exitingTeardown, exitProcess, withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect, Layer, Logger } from 'effect';
import { Digest } from 'effect/crypto';

import { BIN_PLATFORM } from '#src/app/cli/bin-platform.ts';
import { harnessKitProgram } from '#src/app/cli/harness-kit-program.ts';
import { PolicySource } from '#src/features/config/lib/policy-source.ts';
import { CONSOLE_LOGGER } from '#src/features/hook/lib/debug-log.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { withFailureReport } from '#src/shared/lib/failure-report.ts';

/**
 * The hook call or subcommand the arguments name, run on Node's standard I/O; any outcome but success blocks, with its
 * reason on standard error, also where the layer cannot be built (`withLayerFailureReport`). Its logs go through
 * Effect's default logger without debug lines, which only the debug log takes.
 *
 * The process ends with 0 on success and with 2 for every other outcome (a failure, a defect, an interruption), since
 * Claude Code lets a tool call run after any exit code other than 0 and 2 (`failClosedTeardown`). The reason is on
 * standard error by then: `Command.run` prints a failure with a user message, and `withFailureReport` writes every
 * other failure and defect there. A subcommand whose run must never block recovers its own failures, down to defects,
 * so it ends with 0. The one exception is a failure that names its exit code with Effect's `Runtime.errorExitCode`
 * marker, which only a command that is not a hook raises (`tracker`'s `CommandFailed`, 1 when the remote refused, as
 * the scripts it replaces exit; `gate`'s `CommandExited`), or an interruption annotated with
 * `Runtime.InterruptExitCode` (a stopped `gate run`).
 */
harnessKitProgram.pipe(
  withFailureReport,
  Effect.provide(PolicySource.layerNoDeps.pipe(Layer.provideMerge(SessionState.layerNoDeps), Layer.provideMerge(Layer.mergeAll(BIN_PLATFORM, Digest.layerWebCrypto, Logger.layer([CONSOLE_LOGGER]))), withLayerFailureReport)),
  NodeRuntime.runMain({
    disableErrorReporting: true,
    teardown: exitingTeardown(failClosedTeardown, exitProcess),
  }),
);
