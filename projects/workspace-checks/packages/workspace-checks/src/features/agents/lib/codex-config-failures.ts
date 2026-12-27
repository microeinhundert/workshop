import { Schema } from 'effect';

/**
 * A line of the Codex configuration that this reader does not understand. The reader knows the `[mcp_servers.<name>]`
 * tables with string and string-list values that the file uses; anything else is refused instead of skipped, so the
 * comparison never passes for what it did not read.
 */
export class McpConfigInvalid extends Schema.TaggedError<
  McpConfigInvalid,
  {
    readonly brand: unique symbol;
  }
>()('McpConfigInvalid', {
  message: Schema.String,
}) {}
