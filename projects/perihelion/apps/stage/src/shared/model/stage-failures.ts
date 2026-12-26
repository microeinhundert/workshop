import { Runtime, Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * No Unreal Engine 5.9 at the engine root: the folder holds no engine, or another version of it.
 */
export class EngineNotFound extends Schema.TaggedError<
  EngineNotFound,
  {
    readonly brand: unique symbol;
  }
>()('EngineNotFound', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the fix.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * Xcode cannot build: it is not installed, not selected, or its license is not accepted yet.
 */
export class XcodeUnusable extends Schema.TaggedError<
  XcodeUnusable,
  {
    readonly brand: unique symbol;
  }
>()('XcodeUnusable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the fix.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * Xcode has no Metal toolchain, which Xcode 26 installs as a component of its own: the engine would keep the shaders as
 * text and compile them on every start.
 */
export class MetalToolchainMissing extends Schema.TaggedError<
  MetalToolchainMissing,
  {
    readonly brand: unique symbol;
  }
>()('MetalToolchainMissing', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the fix.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The project's editor modules are not built, so the engine would offer to build them in a dialog instead of running.
 */
export class EditorNotBuilt extends Schema.TaggedError<
  EditorNotBuilt,
  {
    readonly brand: unique symbol;
  }
>()('EditorNotBuilt', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the fix.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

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
 * An engine run with a deadline (the build tool writing the compile database) had not finished when the deadline
 * passed, and was stopped.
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
 * The engine's MCP client ended without a readable record of the call it was asked for: it wrote none, as a client
 * that stopped before it wrote it leaves it, or one that is not a record.
 */
export class McpRecordUnreadable extends Schema.TaggedError<
  McpRecordUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('McpRecordUnreadable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the folder and why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The project's Automation tests did not all pass, or none ran: the report the engine wrote says which.
 */
export class AutomationTestsFailed extends Schema.TaggedError<
  AutomationTestsFailed,
  {
    readonly brand: unique symbol;
  }
>()('AutomationTestsFailed', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the tests that did not pass.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The engine crashed while it ran the Automation tests, which leaves no report of them: its log names the Spec that ran
 * and what went wrong.
 */
export class AutomationTestsCrashed extends Schema.TaggedError<
  AutomationTestsCrashed,
  {
    readonly brand: unique symbol;
  }
>()('AutomationTestsCrashed', {
  message: Schema.String,
}) {
  /**
   * The exit code the process ends with: the engine's own for a crash, whatever code or signal this one ended with.
   */
  override readonly [Runtime.errorExitCode] = 3;

  /**
   * What a person reads when the command stops, below what the crash reporter printed: the message, which names the
   * Spec, the assertion or the fatal error, and the log.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The engine ended the Automation tests otherwise than it should, before it had written their report, and its log holds
 * no crash that would say why.
 */
export class AutomationTestsUnreported extends Schema.TaggedError<
  AutomationTestsUnreported,
  {
    readonly brand: unique symbol;
  }
>()('AutomationTestsUnreported', {
  exitCode: Schema.Int,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names how the engine ended, that there is no report,
   * the crash report where there is one, and the log.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }

  /**
   * The exit code the process ends with: the engine's own, or 1 where a signal or the deadline ended it.
   */
  override get [Runtime.errorExitCode]() {
    return this.exitCode;
  }
}

/**
 * The engine ended without a readable report of its Automation tests: it wrote none, as a run that stopped before the
 * tests ended leaves it, or one that is not a report.
 */
export class AutomationReportUnreadable extends Schema.TaggedError<
  AutomationReportUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('AutomationReportUnreadable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the folder and why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * An agent-mode run of the engine ended with 0, but its result file says it did not end well: the engine did not call
 * it ok, or it logged an error.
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
 * The folder of the checkout in which an agent-mode run of the engine is to write its own log and result file could
 * not be made, so the run does not start.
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

/**
 * A programmer command names nothing to program, or names it twice: no Fixture (`--id`, or `--group` with or without
 * `--index`), no truss (`--rail` or `--flown`), no laser projector (`--index`, or `--bank` and `--gap`), a strobe by
 * its `--index` beside a `--row` or a `--column`, a stretch of a pixel line (`--from` and `--to`) that holds no tube's
 * middle, or no picture for the screens (`--preset` or `--layer`), which the stage would pass over, settle in silence
 * or refuse.
 */
export class ProgrammerTargetUnnamed extends Schema.TaggedError<
  ProgrammerTargetUnnamed,
  {
    readonly brand: unique symbol;
  }
>()('ProgrammerTargetUnnamed', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the flags to give.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * `set-lasers` names a gap column in a bank that holds none: the gap columns' projectors are in the bank `gaps` alone.
 */
export class GapColumnMisplaced extends Schema.TaggedError<
  GapColumnMisplaced,
  {
    readonly brand: unique symbol;
  }
>()('GapColumnMisplaced', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the flags to give.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * `set-trusses` gives a Rail a travel, which the stage refuses: a Rail stands on the deck and travels nowhere, only a
 * Flown batten comes down toward the audience.
 */
export class RailTravelRefused extends Schema.TaggedError<
  RailTravelRefused,
  {
    readonly brand: unique symbol;
  }
>()('RailTravelRefused', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the truss that travels.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A request to the running stage over Remote Control failed: nothing listened, it refused the request, its answer was
 * unreadable or the command was one the stage cannot take, as the client's message says.
 */
export class RemoteRequestFailed extends Schema.TaggedError<
  RemoteRequestFailed,
  {
    readonly brand: unique symbol;
  }
>()('RemoteRequestFailed', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the client's message, which names the address or the refusal.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
