// @node-only: runs or signals a child process, which only Node can.

import { Schema } from 'effect';

import { ServerOnlyCause } from '#src/shared/lib/server-only-cause.ts';

/**
 * A process that was started and read to the end of its output, but ended with no exit code: a signal killed it. It
 * names the signal (`SIGKILL`) and keeps what the process wrote, for the report of whoever ran it.
 */
export class ProcessSignalled extends Schema.TaggedError<
  ProcessSignalled,
  {
    readonly brand: unique symbol;
  }
>()('ProcessSignalled', {
  message: Schema.String,
  signal: Schema.String,
  stderr: Schema.String,
  stdout: Schema.String,
}) {}

/**
 * A command that could not be started: the platform's message says why (no such program, no permission).
 * The platform error itself is kept for diagnostics and never encoded.
 */
export class ProcessNotStarted extends Schema.TaggedError<
  ProcessNotStarted,
  {
    readonly brand: unique symbol;
  }
>()('ProcessNotStarted', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}

/**
 * An id that names no process, or no process group, to signal: the system reads 0 and a negative id as groups, 0 as
 * that of the caller, and a group's id is given negated, where that of the group 1 would mean every process the caller
 * may signal. Nothing was signalled. The id is any number, `NaN` and the infinite ones included, which are refused too.
 */
export class ProcessIdRefused extends Schema.TaggedError<
  ProcessIdRefused,
  {
    readonly brand: unique symbol;
  }
>()('ProcessIdRefused', {
  // @effect-diagnostics-next-line schemaNumber:off -- NaN and the infinite numbers are ids it refuses too.
  id: Schema.Number,
  message: Schema.String,
}) {}

/**
 * A process that started but whose end or output could not be observed (the platform
 * lost the child, or a pipe or the input failed): the command is there, so the tool
 * is not missing. The platform error is kept for diagnostics and never encoded.
 */
export class ProcessLost extends Schema.TaggedError<
  ProcessLost,
  {
    readonly brand: unique symbol;
  }
>()('ProcessLost', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}

/**
 * A process that had not finished when its deadline passed, and
 * was stopped (and killed after its grace). It names the deadline.
 */
export class ProcessTimedOut extends Schema.TaggedError<
  ProcessTimedOut,
  {
    readonly brand: unique symbol;
  }
>()('ProcessTimedOut', {
  after: Schema.Duration,
  message: Schema.String,
}) {}

/**
 * A bounded process that did not run to an exit code, and why: it was not started, it
 * was lost after it started, a signal ended it, or it was stopped at its deadline.
 */
export class ProcessUnfinished extends Schema.TaggedError<
  ProcessUnfinished,
  {
    readonly brand: unique symbol;
  }
>()('ProcessUnfinished', {
  message: Schema.String,
  reason: Schema.Union([ProcessLost, ProcessNotStarted, ProcessSignalled, ProcessTimedOut]),
}) {}
