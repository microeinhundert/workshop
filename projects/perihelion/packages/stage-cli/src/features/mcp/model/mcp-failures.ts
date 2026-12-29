import { Schema } from 'effect';
import { CliError } from 'effect/cli';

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
