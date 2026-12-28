import { ToolFailed } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';
import { AiError } from 'effect/ai';
import { CliError } from 'effect/cli';

/**
 * Claude cannot be reached for any task: the API refused the key, the account's quota or rate limit is spent, or the
 * API or the network kept failing after every retry. Unlike a task Claude did not finish, it is not the case's
 * problem, so it stops the run instead of leaving every case after it inconclusive.
 */
export class ClaudeUnavailable extends Schema.TaggedError<
  ClaudeUnavailable,
  {
    readonly brand: unique symbol;
  }
>()('ClaudeUnavailable', {
  message: Schema.String,
  reason: AiError.AiErrorReason,
}) {
  /**
   * What a person reads when the run stops for it: that Claude is unavailable, and why.
   */
  override get [CliError.userMessage]() {
    return `Claude is unavailable, so the run stopped: ${this.message}`;
  }
}

/**
 * The failure of a plan Claude returned that cannot be used as it is; no part of it runs.
 */
export const unusablePlan = (reason: string) => {
  return ToolFailed.make({
    message: `Claude returned a plan that cannot be used: ${reason}`,
    output: '',
  });
};
