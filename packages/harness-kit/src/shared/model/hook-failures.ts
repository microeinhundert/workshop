import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The hook could not read its payload: unreadable standard input, text that is not a Claude Code payload, or the payload
 * of another event than the one the hook is configured for, or a standard input still open at the deadline. `Command.run`
 * prints its user message to standard error (through `Console.error`), where Claude Code shows it to the agent.
 */
export class HookInputInvalid extends Schema.TaggedError<
  HookInputInvalid,
  {
    readonly brand: unique symbol;
  }
>()('HookInputInvalid', {
  message: Schema.String,
}) {
  /**
   * What the command line prints for the invalid input: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
