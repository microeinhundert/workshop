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
