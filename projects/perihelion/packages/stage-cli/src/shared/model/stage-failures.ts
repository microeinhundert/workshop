import { Schema } from 'effect';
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
 * A system the stage is not built on.
 */
export class PlatformUnsupported extends Schema.TaggedError<
  PlatformUnsupported,
  {
    readonly brand: unique symbol;
  }
>()('PlatformUnsupported', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the systems it is built on.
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
 * Xcode has no Metal toolchain, which Xcode 26 installs as a component of its
 * own: the engine would keep the shaders as text and compile them on every start.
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
