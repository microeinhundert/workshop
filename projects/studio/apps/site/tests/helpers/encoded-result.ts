import { Schema } from 'effect';
import { McpSchema } from 'effect/ai';

/**
 * Encodes a tool result as the JSON the MCP endpoint sends.
 */
export const encodeResult = Schema.encodeEffect(Schema.fromJsonString(Schema.toCodecJson(McpSchema.CallToolResult)));
