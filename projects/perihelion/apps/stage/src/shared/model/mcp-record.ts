import { Schema } from 'effect';

/**
 * The record the engine's MCP client (`mcp_smoke.py live --out <folder>`) writes as `mcp.json`, as far as the command
 * reads it: what the call answered, the text of each text item (cut at 500 characters by the client) and the kind of
 * every other item, such as `image`.
 */
export const McpRecord = Schema.Struct({
  call: Schema.Struct({
    content: Schema.Array(Schema.String),
  }),
});

/**
 * The record of a call, decoded.
 */
export type McpRecord = typeof McpRecord.Type;
