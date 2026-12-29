import { Schema } from 'effect';

/**
 * An MCP server as both agent configurations declare it, reduced to what decides how it
 * starts: the address of a remote server, or the command and arguments of a local one. Fields
 * only one agent reads (Claude Code's `type` and `alwaysLoad`) are left out when decoding.
 */
export const McpServerSchema = Schema.Union([
  Schema.Struct({
    url: Schema.String,
  }),
  Schema.Struct({
    args: Schema.Array(Schema.String).pipe(Schema.optionalKey),
    command: Schema.String,
  }),
]);

/**
 * The servers of a configuration by name.
 */
export const McpServersSchema = Schema.Record(Schema.String, McpServerSchema);

/**
 * The MCP servers of a configuration by name.
 */
export type McpServers = typeof McpServersSchema.Type;
