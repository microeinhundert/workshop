import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The verifier asked to run a command outside its checks; `message` tells the agent which commands it may run. The
 * command line prints it to standard error, where Claude Code shows it to the agent.
 */
export class CommandRefused extends Schema.TaggedError<
  CommandRefused,
  {
    readonly brand: unique symbol;
  }
>()('CommandRefused', {
  command: Schema.String,
  message: Schema.String,
}) {
  /**
   * What the command line prints for the refusal: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The hook could not read its input: unreadable standard input, text that is not JSON, another tool's call, or a
 * SessionStart input without a working directory. The command line prints it to standard error, where Claude Code
 * shows it to the agent.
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

/**
 * The session-start hook could not find the checkout the session works in: the search up from the session's working
 * directory failed, or reading the input and the search together took longer than the hook allows. The command line
 * prints it to standard error, where Claude Code shows it to the agent.
 */
export class CheckoutSearchFailed extends Schema.TaggedError<
  CheckoutSearchFailed,
  {
    readonly brand: unique symbol;
  }
>()('CheckoutSearchFailed', {
  message: Schema.String,
}) {
  /**
   * What the command line prints for the failed search: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * CodeGraph could not sync its index at session start: its command could not be run, failed or took too long. The
 * session-start hook turns it into context that tells the agent to sync by hand.
 */
export class CodeGraphSyncFailed extends Schema.TaggedError<
  CodeGraphSyncFailed,
  {
    readonly brand: unique symbol;
  }
>()('CodeGraphSyncFailed', {
  message: Schema.String,
}) {}
