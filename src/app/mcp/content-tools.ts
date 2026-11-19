import { Context, Effect, Function, Layer, Record, Result, Schema } from 'effect';
import { McpSchema, McpServer, Tool } from 'effect/ai';

import type { AuthenticationError } from '@/app/http/errors';
import { attachmentFailureResult } from '@/app/mcp/attachment-diagnostics';
import { ComposeAttachImage, ComposeBulkStatus, ComposeGenerateBulk, ComposePollBulk, ComposeRead, ComposeResult, ComposeResultChunk } from '@/app/mcp/tool-definitions';
import { type Encode, encodeJsonWith, encodeWith, type Operation, respond, TOOL_OPERATIONS } from '@/app/mcp/tool-operations';
import type { DraftReadSchema } from '@/features/drafts/model/draft-views';
import { ResultChunkPositionSchema } from '@/features/results/model/result-views';
import type { StudioFailure } from '@/shared/model/errors';

/**
 * Publishes every input schema closed and decodes inputs the same way, so hosts and Studio agree that a tool
 * accepts only the properties it declares.
 */
const CLOSED: Schema.ToJsonSchemaOptions & { readonly onExcessProperty: 'error' } = { onExcessProperty: 'error' };

/**
 * A tool definition whose results the server's tool API answers.
 */
type ContentTool = Tool.Tool<string, { readonly failure: Schema.Top; readonly failureMode: Tool.FailureMode; readonly parameters: Schema.Top; readonly success: Schema.Top }>;

/**
 * A failure a tool reports to the model.
 */
type ToolFailure = AuthenticationError | StudioFailure;

/**
 * How a tool whose result carries more than JSON answers MCP calls: its structured content, its JSON text summary,
 * the image or resource-link content that follows the summary, and the error result of a failure.
 */
interface ContentSpec<Input, Value, Presented> {
  readonly blocks: (presented: Presented) => readonly McpSchema.ContentBlock[];
  readonly failure: (error: ToolFailure) => McpSchema.CallToolResult;
  readonly operation: Operation<Input, Value, Presented>;
  readonly structured: Encode<Presented, unknown>;
  readonly summary: Encode<Presented, string>;
  readonly tool: ContentTool;
}

/**
 * Decodes the JSON Schema of a tool's input; a struct's schema always describes an object.
 */
const decodeToolJson = Schema.decodeUnknownEffect(McpSchema.ToolJson);

/**
 * The structured content and text summary of a result sent alike to the model and to the host.
 */
const outputs = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>) => {
  return { structured: encodeWith(schema), summary: encodeJsonWith(schema) };
};

/**
 * A result without content beyond its summary.
 */
const withoutBlocks = Function.constant([]);

/**
 * The error result of a failed call: its message, as the toolkit tools report failures.
 */
const failureResult = (error: ToolFailure) => {
  return McpSchema.CallToolResult.make({ content: [McpSchema.TextContent.make({ text: error.message })], isError: true });
};

/**
 * The `tools/list` entry of a tool, from its definition: closed input schema, output schema, hints and metadata.
 */
const describeTool = Effect.fnUntraced(function* (tool: ContentTool) {
  const inputSchema = yield* Effect.orDie(decodeToolJson(Schema.toJsonSchemaDocument(tool.parametersSchema, CLOSED).schema));

  return McpSchema.Tool.make({
    _meta: Context.getOrUndefined(tool.annotations, Tool.Meta),
    annotations: McpSchema.ToolAnnotations.make({
      destructiveHint: Context.get(tool.annotations, Tool.Destructive),
      idempotentHint: Context.get(tool.annotations, Tool.Idempotent),
      openWorldHint: Context.get(tool.annotations, Tool.OpenWorld),
      readOnlyHint: Context.get(tool.annotations, Tool.Readonly),
    }),
    description: Tool.getDescription(tool),
    inputSchema,
    name: tool.name,
    outputSchema: Schema.toJsonSchemaDocument(tool.successSchema).schema,
  });
});

/**
 * Presents a successful call: the structured content, its summary, then the tool's extra content.
 */
const completeResult = Effect.fnUntraced(function* <Input, Value, Presented>(spec: ContentSpec<Input, Value, Presented>, input: Input) {
  const presented = yield* respond(spec.operation, input);
  const structuredContent = yield* spec.structured(presented);
  const text = yield* spec.summary(presented);

  return McpSchema.CallToolResult.make({ content: [McpSchema.TextContent.make({ text }), ...spec.blocks(presented)], structuredContent });
});

/**
 * Answers one call: undecodable input is an invalid-params error, and a failed call an error result.
 */
const handleWith = <Input, Value, Presented>(spec: ContentSpec<Input, Value, Presented>) => {
  const decode = Schema.decodeUnknownEffect(spec.operation.input);

  return Effect.fnUntraced(function* (payload: Schema.Json) {
    const input = yield* Effect.mapError(decode(payload, CLOSED), (error) => {
      return McpSchema.InvalidParams.make({ message: error.message });
    });

    const outcome = yield* Effect.result(completeResult(spec, input));

    return Result.getOrElse(outcome, spec.failure);
  });
};

/**
 * Registers a tool whose results carry more than JSON through the server's tool API.
 */
const contentTool = <Input, Value, Presented>(spec: ContentSpec<Input, Value, Presented>) => {
  return Layer.effectDiscard(
    Effect.gen(function* () {
      const server = yield* McpServer.McpServer;
      const tool = yield* describeTool(spec.tool);

      yield* server.addTool({ annotations: spec.tool.annotations, handle: handleWith(spec), tool });
    }),
  );
};

/**
 * A resource link to the private page of a generation group.
 */
const groupLink = (group: { readonly view_url: string }) => {
  return [
    McpSchema.ResourceLink.make({
      description: 'Open this private generation group to preview and download each original image.',
      mimeType: 'text/html',
      name: 'flux-generation-group',
      uri: group.view_url,
    }),
  ];
};

/**
 * A resource link to the private detail page of a finished result.
 */
const resultLink = (stored: { readonly result: { readonly view_url: string } }) => {
  return [
    McpSchema.ResourceLink.make({
      description: 'Open the private Studio detail page to preview and download the completed image.',
      mimeType: 'text/html',
      name: 'flux-composition',
      uri: stored.result.view_url,
    }),
  ];
};

/**
 * Inline image content for a read draft, so the model can see the saved references.
 */
const referenceImages = (draft: typeof DraftReadSchema.Type) => {
  return Record.collect(draft.images, (_slot, image) => {
    return McpSchema.ImageContent.make({ data: image.data, mimeType: image.mime });
  });
};

/**
 * The tools whose results carry images, resource links, a narrower summary or a machine-readable failure.
 */
export const contentTools = Layer.mergeAll(
  contentTool({
    ...outputs(ComposeAttachImage.successSchema),
    blocks: withoutBlocks,
    failure: attachmentFailureResult,
    operation: TOOL_OPERATIONS.compose_attach_image,
    tool: ComposeAttachImage,
  }),
  contentTool({ ...outputs(ComposeRead.successSchema), blocks: referenceImages, failure: failureResult, operation: TOOL_OPERATIONS.compose_read, tool: ComposeRead }),
  contentTool({ ...outputs(ComposeResult.successSchema), blocks: resultLink, failure: failureResult, operation: TOOL_OPERATIONS.compose_result, tool: ComposeResult }),
  contentTool({
    blocks: withoutBlocks,
    failure: failureResult,
    operation: TOOL_OPERATIONS.compose_result_chunk,
    structured: encodeWith(ComposeResultChunk.successSchema),
    summary: encodeJsonWith(ResultChunkPositionSchema),
    tool: ComposeResultChunk,
  }),
  contentTool({
    ...outputs(ComposeGenerateBulk.successSchema),
    blocks: groupLink,
    failure: failureResult,
    operation: TOOL_OPERATIONS.compose_generate_bulk,
    tool: ComposeGenerateBulk,
  }),
  contentTool({ ...outputs(ComposeBulkStatus.successSchema), blocks: groupLink, failure: failureResult, operation: TOOL_OPERATIONS.compose_bulk_status, tool: ComposeBulkStatus }),
  contentTool({ ...outputs(ComposePollBulk.successSchema), blocks: groupLink, failure: failureResult, operation: TOOL_OPERATIONS.compose_poll_bulk, tool: ComposePollBulk }),
);
