import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The compiler refused global shaders of the project.
 */
export class GlobalShadersBroken extends Schema.TaggedError<
  GlobalShadersBroken,
  {
    readonly brand: unique symbol;
  }
>()('GlobalShadersBroken', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which holds the compiler's own errors.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The engine ended cleanly without having compiled every global
 * shader of the project: a type it left out, or no output at all.
 */
export class GlobalShadersNotCompiled extends Schema.TaggedError<
  GlobalShadersNotCompiled,
  {
    readonly brand: unique symbol;
  }
>()('GlobalShadersNotCompiled', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the types left out or the file and the cause.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The project's sources do not say which global shaders there are to compile: they
 * cannot be read, none registers a shader, or a shader's file is registered by none.
 */
export class ShaderSourcesUnusable extends Schema.TaggedError<
  ShaderSourcesUnusable,
  {
    readonly brand: unique symbol;
  }
>()('ShaderSourcesUnusable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the files and what to do.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
