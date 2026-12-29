import { Runtime, Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * An engine run (the build, the Generator, the tests, the editor or the game) ended with another exit code than 0. The
 * engine printed why above; the process ends with the engine's own code (Effect's `Runtime.errorExitCode` marker), and
 * the runtime does not print the failure again (`Runtime.errorReported`).
 */
export class EngineRunFailed extends Schema.TaggedError<
  EngineRunFailed,
  {
    readonly brand: unique symbol;
  }
>()('EngineRunFailed', {
  exitCode: Schema.Int,
  message: Schema.String,
}) {
  /**
   * Whether the runtime should still report the failure: no, the engine printed its own report.
   */
  override readonly [Runtime.errorReported] = false;

  /**
   * The exit code the process ends with: the engine's own.
   */
  override get [Runtime.errorExitCode]() {
    return this.exitCode;
  }
}

/**
 * A signal ended an engine run (the build, the Generator, the tests, the editor or the game) before it exited, as
 * stopping it from another terminal, the system's memory pressure or a crash of the engine's own does.
 */
export class EngineRunSignalled extends Schema.TaggedError<
  EngineRunSignalled,
  {
    readonly brand: unique symbol;
  }
>()('EngineRunSignalled', {
  message: Schema.String,
  signal: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the run and the signal.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * An engine run with a deadline (the build tool writing the compile
 * database) had not finished when the deadline passed, and was stopped.
 */
export class EngineRunTimedOut extends Schema.TaggedError<
  EngineRunTimedOut,
  {
    readonly brand: unique symbol;
  }
>()('EngineRunTimedOut', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the run and the deadline.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * An engine run did not run to an exit code: the program could not be started, or its end could not be observed.
 */
export class EngineRunUnfinished extends Schema.TaggedError<
  EngineRunUnfinished,
  {
    readonly brand: unique symbol;
  }
>()('EngineRunUnfinished', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the run and the platform's reason.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * An agent-mode run of the engine ended with 0, but its result file says it
 * did not end well: the engine did not call it ok, or it logged an error.
 */
export class EngineRunUnclean extends Schema.TaggedError<
  EngineRunUnclean,
  {
    readonly brand: unique symbol;
  }
>()('EngineRunUnclean', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the reason or the errors logged.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * An agent-mode run of the engine left nothing the stage can judge it by where the stage asked for it: no result file
 * or one that is not a result, or, for a capture, no log that can be read.
 */
export class EngineResultUnreadable extends Schema.TaggedError<
  EngineResultUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('EngineResultUnreadable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file and why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The folder of the checkout in which an agent-mode run of the engine is to write
 * its own log and result file could not be made, so the run does not start.
 */
export class RunFilesUnwritable extends Schema.TaggedError<
  RunFilesUnwritable,
  {
    readonly brand: unique symbol;
  }
>()('RunFilesUnwritable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the folder and why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
