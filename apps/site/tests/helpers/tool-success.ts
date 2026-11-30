import { LookupTable } from '@studio/effect-kit';
import { Array, type Effect, Schema, Tuple } from 'effect';
import type { McpSchema } from 'effect/ai';

import { STUDIO_TOOLS } from '#src/app/mcp/tool-registry.ts';

/**
 * Every public tool by the name a test calls it with: the registry of the MCP server.
 */
const TOOLS = STUDIO_TOOLS;

/**
 * The name of a public tool.
 */
export type ToolName = keyof typeof TOOLS;

/**
 * The structured content a tool answers a successful call with, as its success schema decodes it.
 */
export type ToolSuccess<Name extends ToolName> = (typeof TOOLS)[Name]['successSchema']['Type'];

/**
 * Decodes the structured content of each tool's successful result through that tool's success schema.
 */
type SuccessDecoders = { readonly [Name in ToolName]: (result: McpSchema.CallToolResult) => Effect.Effect<ToolSuccess<Name>, Schema.SchemaError> };

/**
 * Decodes a result's structured content through the JSON codec of a tool's success schema.
 */
const structuredContentOf = <
  Success extends Schema.Top & {
    readonly DecodingServices: never;
  },
>(tool: {
  readonly successSchema: Success;
}) => {
  const decode = Schema.decodeUnknownEffect(Schema.toCodecJson(tool.successSchema));

  return (result: McpSchema.CallToolResult) => {
    return decode(result.structuredContent);
  };
};

/**
 * The structured content decoder of every public tool.
 */
const SUCCESS_DECODERS = LookupTable.make<SuccessDecoders>({
  compose_attach_image: structuredContentOf(TOOLS.compose_attach_image),
  compose_attach_image_url: structuredContentOf(TOOLS.compose_attach_image_url),
  compose_attach_snapshot: structuredContentOf(TOOLS.compose_attach_snapshot),
  compose_create: structuredContentOf(TOOLS.compose_create),
  compose_delete_generation: structuredContentOf(TOOLS.compose_delete_generation),
  compose_delete_group: structuredContentOf(TOOLS.compose_delete_group),
  compose_draft_state: structuredContentOf(TOOLS.compose_draft_state),
  compose_edit: structuredContentOf(TOOLS.compose_edit),
  compose_generate: structuredContentOf(TOOLS.compose_generate),
  compose_generate_group: structuredContentOf(TOOLS.compose_generate_group),
  compose_generations: structuredContentOf(TOOLS.compose_generations),
  compose_group_status: structuredContentOf(TOOLS.compose_group_status),
  compose_history: structuredContentOf(TOOLS.compose_history),
  compose_inspect_image: structuredContentOf(TOOLS.compose_inspect_image),
  compose_open: structuredContentOf(TOOLS.compose_open),
  compose_poll: structuredContentOf(TOOLS.compose_poll),
  compose_poll_group: structuredContentOf(TOOLS.compose_poll_group),
  compose_read: structuredContentOf(TOOLS.compose_read),
  compose_remove_reference: structuredContentOf(TOOLS.compose_remove_reference),
  compose_repeat: structuredContentOf(TOOLS.compose_repeat),
  compose_result: structuredContentOf(TOOLS.compose_result),
  compose_result_chunk: structuredContentOf(TOOLS.compose_result_chunk),
  compose_stage_catalog: structuredContentOf(TOOLS.compose_stage_catalog),
  compose_status: structuredContentOf(TOOLS.compose_status),
  compose_update: structuredContentOf(TOOLS.compose_update),
  snapshot_inspect: structuredContentOf(TOOLS.snapshot_inspect),
  snapshot_saved: structuredContentOf(TOOLS.snapshot_saved),
  snapshot_search: structuredContentOf(TOOLS.snapshot_search),
});

/**
 * Decodes the structured content of a successful call of the named tool.
 */
export const decodeToolSuccess = <Name extends ToolName>(name: Name, result: McpSchema.CallToolResult) => {
  const decode: SuccessDecoders[Name] = SUCCESS_DECODERS.get(name);

  return decode(result);
};

/**
 * The names of every public tool, in alphabetical order: the keys of the one decoder table above.
 */
export const TOOL_NAMES: readonly string[] = Array.map(SUCCESS_DECODERS.toEntries(), Tuple.get(0));
