import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The HLSL of the stage breaks a rule of its style: each finding is printed above, as `file:line rule: what is wrong
 * and what to write`.
 */
export class ShaderFindingsReported extends Schema.TaggedError<
  ShaderFindingsReported,
  {
    readonly brand: unique symbol;
  }
>()('ShaderFindingsReported', {
  count: Schema.Int,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which counts the findings.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
