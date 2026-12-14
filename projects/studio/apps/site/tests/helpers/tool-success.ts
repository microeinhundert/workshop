import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, type Effect, Schema, Tuple } from 'effect';
import type { McpSchema } from 'effect/ai';

import { StudioToolkit } from '#src/app/mcp/tool-registry.ts';

/**
 * The name of a public tool.
 */
export type ToolName = keyof typeof StudioToolkit.tools;

/**
 * The structured content a tool answers a successful call with, as its success schema decodes it.
 */
export type ToolSuccess<Name extends ToolName> = (typeof StudioToolkit.tools)[Name]['successSchema']['Type'];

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
  compose_attach_image: structuredContentOf(StudioToolkit.tools.compose_attach_image),
  compose_attach_image_url: structuredContentOf(StudioToolkit.tools.compose_attach_image_url),
  compose_attach_snapshot: structuredContentOf(StudioToolkit.tools.compose_attach_snapshot),
  compose_choose_mode: structuredContentOf(StudioToolkit.tools.compose_choose_mode),
  compose_create: structuredContentOf(StudioToolkit.tools.compose_create),
  compose_delete_draft: structuredContentOf(StudioToolkit.tools.compose_delete_draft),
  compose_delete_generation: structuredContentOf(StudioToolkit.tools.compose_delete_generation),
  compose_delete_group: structuredContentOf(StudioToolkit.tools.compose_delete_group),
  compose_draft_state: structuredContentOf(StudioToolkit.tools.compose_draft_state),
  compose_edit: structuredContentOf(StudioToolkit.tools.compose_edit),
  compose_generate: structuredContentOf(StudioToolkit.tools.compose_generate),
  compose_generate_group: structuredContentOf(StudioToolkit.tools.compose_generate_group),
  compose_generations: structuredContentOf(StudioToolkit.tools.compose_generations),
  compose_group_status: structuredContentOf(StudioToolkit.tools.compose_group_status),
  compose_history: structuredContentOf(StudioToolkit.tools.compose_history),
  compose_open: structuredContentOf(StudioToolkit.tools.compose_open),
  compose_poll: structuredContentOf(StudioToolkit.tools.compose_poll),
  compose_poll_group: structuredContentOf(StudioToolkit.tools.compose_poll_group),
  compose_read: structuredContentOf(StudioToolkit.tools.compose_read),
  compose_remove_reference: structuredContentOf(StudioToolkit.tools.compose_remove_reference),
  compose_repeat: structuredContentOf(StudioToolkit.tools.compose_repeat),
  compose_report_widget_failure: structuredContentOf(StudioToolkit.tools.compose_report_widget_failure),
  compose_request_reference: structuredContentOf(StudioToolkit.tools.compose_request_reference),
  compose_result: structuredContentOf(StudioToolkit.tools.compose_result),
  compose_show_draft: structuredContentOf(StudioToolkit.tools.compose_show_draft),
  compose_stage_catalog: structuredContentOf(StudioToolkit.tools.compose_stage_catalog),
  compose_status: structuredContentOf(StudioToolkit.tools.compose_status),
  compose_update: structuredContentOf(StudioToolkit.tools.compose_update),
  snapshot_inspect: structuredContentOf(StudioToolkit.tools.snapshot_inspect),
  snapshot_preview: structuredContentOf(StudioToolkit.tools.snapshot_preview),
  snapshot_saved: structuredContentOf(StudioToolkit.tools.snapshot_saved),
  snapshot_search: structuredContentOf(StudioToolkit.tools.snapshot_search),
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
