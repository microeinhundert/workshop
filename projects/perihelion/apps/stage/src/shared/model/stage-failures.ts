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
 * An agent-mode run of the engine ended without a readable result file: it wrote none, or one that is not a result.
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
 * clang-format could not format a source file: the file does not parse, or the style is invalid.
 */
export class SourceUnformattable extends Schema.TaggedError<
  SourceUnformattable,
  {
    readonly brand: unique symbol;
  }
>()('SourceUnformattable', {
  file: Schema.String,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A check found source files that clang-format would change.
 */
export class SourcesUnformatted extends Schema.TaggedError<
  SourcesUnformatted,
  {
    readonly brand: unique symbol;
  }
>()('SourcesUnformatted', {
  files: Schema.Array(Schema.String),
  message: Schema.String,
}) {
  /**
   * What a person reads when the check fails: the message, which lists the files and names the fix.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * clang-tidy cannot analyse the C++: Homebrew's LLVM, which carries it, is not installed, or its version is not the
 * LLVM the workspace pins.
 */
export class ClangTidyUnusable extends Schema.TaggedError<
  ClangTidyUnusable,
  {
    readonly brand: unique symbol;
  }
>()('ClangTidyUnusable', {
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
 * The compile database the build tool wrote cannot be read, or holds no translation unit of the project's own C++.
 */
export class CompileDatabaseUnreadable extends Schema.TaggedError<
  CompileDatabaseUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('CompileDatabaseUnreadable', {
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
 * clang-tidy ended without a verdict on a source file: it could not be started, a signal ended it, or it exited with
 * another code than 0 and reported nothing it found.
 */
export class ClangTidyFailed extends Schema.TaggedError<
  ClangTidyFailed,
  {
    readonly brand: unique symbol;
  }
>()('ClangTidyFailed', {
  file: Schema.String,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file and what clang-tidy printed.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The lint found something in the project's C++: each finding is printed above, as `file:line:column check message`.
 */
export class LintFindingsReported extends Schema.TaggedError<
  LintFindingsReported,
  {
    readonly brand: unique symbol;
  }
>()('LintFindingsReported', {
  count: Schema.Int,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which counts the findings and names the next step.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A capture ended without every file it should have written, though the engine exited 0, as a run that quit before its
 * frame or whose capture failed leaves it: the files missing from the captures folder.
 */
export class CaptureIncomplete extends Schema.TaggedError<
  CaptureIncomplete,
  {
    readonly brand: unique symbol;
  }
>()('CaptureIncomplete', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the files missing.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A programmer command names nothing to program, or names it twice: no Fixture (`--id`, or `--group` with or without
 * `--index`) or no truss (`--rail` or `--flown`), which the stage would pass over in silence.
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
