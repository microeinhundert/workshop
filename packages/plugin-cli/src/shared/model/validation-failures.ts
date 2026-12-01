import { Effect, Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A plugin or skill cannot be validated; the CLI renders the actionable message once.
 */
export class ValidationFailed extends Schema.TaggedError<
  ValidationFailed,
  {
    readonly brand: unique symbol;
  }
>()('ValidationFailed', {
  message: Schema.String,
}) {
  /**
   * The validation diagnostic presented by Effect's CLI formatter.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * Constructs a validation failure without exposing a platform stack trace.
 */
export const validationFailed = (message: string) => {
  return ValidationFailed.make({
    message,
  });
};

/**
 * A platform failure that stops validation, as a failure a person reads once instead of a raw cause.
 */
export const failedWith = (step: string) => {
  return (cause: { readonly message: string }) => {
    return Effect.fail(validationFailed(`${step}: ${cause.message}`));
  };
};
